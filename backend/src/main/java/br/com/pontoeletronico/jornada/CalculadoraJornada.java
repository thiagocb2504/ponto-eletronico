package br.com.pontoeletronico.jornada;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

/**
 * Regras de jornada: intervalo, saldo, faltas, atrasos e fechamento (RF04, RF09, fase 7).
 *
 * <p>Código puro, sem Spring nem banco, para ser testado à exaustão. Premissas atuais:
 * <ul>
 *   <li>O dia de uma marcação é a data local no fuso da empresa (jornadas que cruzam a meia-noite
 *       ficam para quando houver escalas noturnas).</li>
 *   <li>O intervalo nunca é descontado automaticamente: só conta o que o colaborador registrou.</li>
 *   <li>Marcações fora de ordem são aceitas e viram {@link Ocorrencia} de inconsistência.</li>
 * </ul>
 */
public final class CalculadoraJornada {

    private static final Comparator<Marcacao> ORDEM =
            Comparator.comparing(Marcacao::momento).thenComparing(m -> m.tipo().ordinal());

    private enum Estado { FORA, TRABALHANDO, ALMOCO }

    private final Parametros parametros;
    private final ZoneId zona;
    private final Clock relogio;

    public CalculadoraJornada(Parametros parametros, ZoneId zona, Clock relogio) {
        this.parametros = Objects.requireNonNull(parametros);
        this.zona = Objects.requireNonNull(zona);
        this.relogio = Objects.requireNonNull(relogio);
    }

    public ZoneId zona() {
        return zona;
    }

    public LocalDate hoje() {
        return LocalDate.ofInstant(relogio.instant(), zona);
    }

    public JornadaDia calcularDia(Contrato contrato, LocalDate data, List<Marcacao> marcacoes) {
        List<Marcacao> ordenadas = marcacoes.stream().sorted(ORDEM).toList();
        Instant agora = relogio.instant();
        LocalDate hoje = hoje();
        List<Ocorrencia> ocorrencias = new ArrayList<>();

        long trabalhadoSeg = 0;
        long intervaloSeg = 0;
        Estado estado = Estado.FORA;
        Instant inicioTrabalho = null;
        Instant inicioAlmoco = null;
        Instant primeiraEntrada = null;
        Instant ultimaSaida = null;

        for (Marcacao m : ordenadas) {
            Instant t = m.momento();
            switch (estado) {
                case FORA -> {
                    if (m.tipo() == TipoRegistro.ENTRADA) {
                        if (ultimaSaida != null) {
                            // Saída e nova entrada no mesmo dia também são intervalo.
                            intervaloSeg += segundos(ultimaSaida, t);
                        }
                        estado = Estado.TRABALHANDO;
                        inicioTrabalho = t;
                        if (primeiraEntrada == null) {
                            primeiraEntrada = t;
                        }
                    } else {
                        adicionar(ocorrencias, Ocorrencia.MARCACAO_SEM_ENTRADA);
                    }
                }
                case TRABALHANDO -> {
                    switch (m.tipo()) {
                        case ENTRADA -> adicionar(ocorrencias, Ocorrencia.ENTRADA_DUPLICADA);
                        case ALMOCO_FIM -> adicionar(ocorrencias, Ocorrencia.ALMOCO_SEM_INICIO);
                        case ALMOCO_INICIO -> {
                            trabalhadoSeg += segundos(inicioTrabalho, t);
                            estado = Estado.ALMOCO;
                            inicioAlmoco = t;
                        }
                        case SAIDA -> {
                            trabalhadoSeg += segundos(inicioTrabalho, t);
                            estado = Estado.FORA;
                            ultimaSaida = t;
                        }
                    }
                }
                case ALMOCO -> {
                    switch (m.tipo()) {
                        case ALMOCO_FIM -> {
                            intervaloSeg += segundos(inicioAlmoco, t);
                            estado = Estado.TRABALHANDO;
                            inicioTrabalho = t;
                        }
                        case ENTRADA -> {
                            // Provável esquecimento do "fim do almoço": trata como volta, mas sinaliza.
                            adicionar(ocorrencias, Ocorrencia.ALMOCO_SEM_FIM);
                            intervaloSeg += segundos(inicioAlmoco, t);
                            estado = Estado.TRABALHANDO;
                            inicioTrabalho = t;
                        }
                        case SAIDA -> {
                            // Não dá para saber se voltou do almoço: não conta tempo, o RH ajusta.
                            adicionar(ocorrencias, Ocorrencia.ALMOCO_SEM_FIM);
                            estado = Estado.FORA;
                            ultimaSaida = t;
                        }
                        case ALMOCO_INICIO -> adicionar(ocorrencias, Ocorrencia.ALMOCO_SEM_FIM);
                    }
                }
            }
        }

        boolean parcial = false;
        if (estado != Estado.FORA) {
            if (data.equals(hoje)) {
                parcial = true;
                if (estado == Estado.TRABALHANDO) {
                    trabalhadoSeg += segundos(inicioTrabalho, agora);
                } else {
                    intervaloSeg += segundos(inicioAlmoco, agora);
                }
            } else {
                if (estado == Estado.ALMOCO) {
                    adicionar(ocorrencias, Ocorrencia.ALMOCO_SEM_FIM);
                }
                adicionar(ocorrencias, Ocorrencia.JORNADA_SEM_SAIDA);
            }
        }

        long trabalhadoMin = trabalhadoSeg / 60;
        long intervaloMin = intervaloSeg / 60;
        boolean diaDeTrabalho = contrato.diaDeTrabalho(data);
        boolean semMarcacao = ordenadas.isEmpty();

        long previstoMin = 0;
        if (diaDeTrabalho && !parcial && !data.isAfter(hoje) && !(semMarcacao && data.equals(hoje))) {
            previstoMin = contrato.cargaDiariaMinutos();
        }
        if (diaDeTrabalho && semMarcacao && data.isBefore(hoje)) {
            adicionar(ocorrencias, Ocorrencia.FALTA);
        }
        if (!diaDeTrabalho && trabalhadoMin > 0) {
            adicionar(ocorrencias, Ocorrencia.TRABALHO_EM_DIA_SEM_JORNADA);
        }

        long saldoMin = 0;
        if (!parcial) {
            long diferenca = trabalhadoMin - previstoMin;
            boolean dentroDaTolerancia = previstoMin > 0 && Math.abs(diferenca) <= parametros.toleranciaDiariaMin();
            saldoMin = dentroDaTolerancia ? 0 : diferenca;
        }
        long extrasMin = Math.max(0, saldoMin);
        if (extrasMin > parametros.limiteExtrasDiaMin()) {
            adicionar(ocorrencias, Ocorrencia.HORAS_EXTRAS_ACIMA_LIMITE);
        }

        long atrasoMin = 0;
        LocalTime entradaPrevista = contrato.entradaPrevista();
        if (diaDeTrabalho && entradaPrevista != null && primeiraEntrada != null) {
            LocalTime entrada = primeiraEntrada.atZone(zona).toLocalTime();
            long diferencaEntrada = Duration.between(entradaPrevista, entrada).toMinutes();
            if (diferencaEntrada > parametros.toleranciaMarcacaoMin()) {
                atrasoMin = diferencaEntrada;
                adicionar(ocorrencias, Ocorrencia.ATRASO);
            }
        }

        if (!parcial && trabalhadoMin > 0 && intervaloMin < parametros.intervaloMinimoPara(trabalhadoMin)) {
            adicionar(ocorrencias, Ocorrencia.INTERVALO_INSUFICIENTE);
        }

        return new JornadaDia(data, trabalhadoMin, intervaloMin, previstoMin, saldoMin, extrasMin, atrasoMin,
                parcial, primeiraEntrada, ultimaSaida, ocorrencias);
    }

    public ResumoPeriodo calcularPeriodo(Contrato contrato, LocalDate inicio, LocalDate fim, List<Marcacao> marcacoes) {
        if (fim.isBefore(inicio)) {
            throw new IllegalArgumentException("fim do período antes do início");
        }
        Map<LocalDate, List<Marcacao>> porDia = marcacoes.stream()
                .collect(Collectors.groupingBy(m -> LocalDate.ofInstant(m.momento(), zona)));

        List<JornadaDia> dias = new ArrayList<>();
        Instant saidaAnterior = null;
        for (LocalDate d = inicio; !d.isAfter(fim); d = d.plusDays(1)) {
            JornadaDia dia = calcularDia(contrato, d, porDia.getOrDefault(d, List.of()));
            if (saidaAnterior != null && dia.primeiraEntrada() != null
                    && Duration.between(saidaAnterior, dia.primeiraEntrada()).toMinutes()
                    < parametros.interjornadaMinimaMin()) {
                dia = dia.comOcorrencia(Ocorrencia.INTERJORNADA_INSUFICIENTE);
            }
            if (dia.ultimaSaida() != null) {
                saidaAnterior = dia.ultimaSaida();
            }
            dias.add(dia);
        }
        return ResumoPeriodo.de(inicio, fim, dias);
    }

    /** Fecha o período somando ao banco de horas. Pendências impedem o fechamento. */
    public FechamentoPeriodo fechar(ResumoPeriodo resumo, long saldoAnteriorMin) {
        List<FechamentoPeriodo.Pendencia> pendencias = new ArrayList<>();
        if (!resumo.fim().isBefore(hoje())) {
            pendencias.add(new FechamentoPeriodo.Pendencia(resumo.fim(), "período ainda não terminou"));
        }
        for (JornadaDia dia : resumo.dias()) {
            if (dia.temInconsistencia()) {
                String motivos = dia.ocorrencias().stream()
                        .filter(Ocorrencia::inconsistencia)
                        .map(Enum::name)
                        .collect(Collectors.joining(", "));
                pendencias.add(new FechamentoPeriodo.Pendencia(dia.data(), "marcações inconsistentes: " + motivos));
            }
        }
        return new FechamentoPeriodo(resumo, saldoAnteriorMin, saldoAnteriorMin + resumo.saldoMin(), pendencias);
    }

    private static long segundos(Instant de, Instant ate) {
        return Math.max(0, Duration.between(de, ate).getSeconds());
    }

    private static void adicionar(List<Ocorrencia> ocorrencias, Ocorrencia ocorrencia) {
        if (!ocorrencias.contains(ocorrencia)) {
            ocorrencias.add(ocorrencia);
        }
    }
}
