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
 *   <li>O dia de uma marcação é a data local no fuso da empresa; na escala noturna, a madrugada (antes do
 *       meio-dia) pertence ao dia anterior ({@link Contrato#diaDaMarcacao}).</li>
 *   <li>Hora noturna reduzida (CLT art. 73): o tempo entre 22 h e 5 h vale 8/7 do relógio, e a prorrogação depois
 *       das 5 h de um trecho que vinha da noite também (Súmula 60, II, do TST). {@code noturnoMin} é a base do
 *       adicional noturno, já reduzida.</li>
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
        return calcularDia(contrato, data, marcacoes, null);
    }

    /**
     * @param especial feriado ou ausência aprovada no dia (ou null). Feriado, férias, atestado, licença e abono do
     *                 dia inteiro tiram a jornada prevista (sem falta); abono parcial só reduz a jornada prevista.
     */
    public JornadaDia calcularDia(Contrato contrato, LocalDate data, List<Marcacao> marcacoes, DiaEspecial especial) {
        List<Marcacao> ordenadas = marcacoes.stream().sorted(ORDEM).toList();
        Instant agora = relogio.instant();
        LocalDate hoje = contrato.diaDaMarcacao(agora, zona);
        List<Ocorrencia> ocorrencias = new ArrayList<>();

        long trabalhadoSeg = 0;
        long noturnoSeg = 0;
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
                            noturnoSeg += segundosNoturnos(inicioTrabalho, t);
                            estado = Estado.ALMOCO;
                            inicioAlmoco = t;
                        }
                        case SAIDA -> {
                            trabalhadoSeg += segundos(inicioTrabalho, t);
                            noturnoSeg += segundosNoturnos(inicioTrabalho, t);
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
                            noturnoSeg += segundosNoturnos(inicioTrabalho, agora);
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

        // Hora reduzida: cada 52 min 30 s noturnos valem 60 min, ou seja, o tempo noturno ganha 1/7 a mais.
        long trabalhadoMin = (trabalhadoSeg + noturnoSeg / 7) / 60;
        long noturnoMin = noturnoSeg * 8 / 7 / 60;
        long intervaloMin = intervaloSeg / 60;
        boolean diaDaEscala = contrato.diaDeTrabalho(data);
        boolean diaInteiroSemJornada = especial != null && !especial.parcial();
        boolean diaDeTrabalho = diaDaEscala && !diaInteiroSemJornada;
        TipoDia tipoDia = !contrato.vigenteEm(data) ? TipoDia.FORA_DO_CONTRATO
                : especial != null ? especial.tipo()
                : diaDaEscala ? TipoDia.TRABALHO : TipoDia.FOLGA;
        String descricaoDia = especial != null && contrato.vigenteEm(data) ? especial.descricao() : null;
        boolean semMarcacao = ordenadas.isEmpty();

        long abonadoMin = 0;
        if (especial != null && especial.tipo().ausencia() && diaDaEscala) {
            abonadoMin = especial.parcial() ? Math.min(especial.minutosAbonados(), contrato.cargaDiariaMinutos())
                    : contrato.cargaDiariaMinutos();
        }

        long previstoMin = 0;
        if (diaDeTrabalho && !parcial && !data.isAfter(hoje) && !(semMarcacao && data.equals(hoje))) {
            long abonado = especial != null ? especial.minutosAbonados() : 0;
            previstoMin = Math.max(0, contrato.cargaDiariaMinutos() - abonado);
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
            java.time.LocalDateTime entrada = java.time.LocalDateTime.ofInstant(primeiraEntrada, zona);
            long diferencaEntrada = Duration.between(data.atTime(entradaPrevista), entrada).toMinutes();
            if (diferencaEntrada > parametros.toleranciaMarcacaoMin()) {
                atrasoMin = diferencaEntrada;
                adicionar(ocorrencias, Ocorrencia.ATRASO);
            }
        }

        if (!parcial && trabalhadoMin > 0 && intervaloMin < parametros.intervaloMinimoPara(trabalhadoMin)) {
            adicionar(ocorrencias, Ocorrencia.INTERVALO_INSUFICIENTE);
        }

        return new JornadaDia(data, trabalhadoMin, intervaloMin, previstoMin, saldoMin, extrasMin, atrasoMin,
                parcial, primeiraEntrada, ultimaSaida, ocorrencias, tipoDia, descricaoDia, abonadoMin, noturnoMin);
    }

    public ResumoPeriodo calcularPeriodo(Contrato contrato, LocalDate inicio, LocalDate fim, List<Marcacao> marcacoes) {
        return calcularPeriodo(contrato, inicio, fim, marcacoes, Calendario.VAZIO);
    }

    /** Período com feriados e ausências aprovadas (ver {@link #calcularDia(Contrato, LocalDate, List, DiaEspecial)}). */
    public ResumoPeriodo calcularPeriodo(Contrato contrato, LocalDate inicio, LocalDate fim, List<Marcacao> marcacoes,
                                         Calendario calendario) {
        return calcularPeriodo(d -> contrato, inicio, fim, marcacoes, calendario);
    }

    /** Período em que a escala pode mudar: {@code contratoDoDia} devolve o contrato vigente em cada data. */
    public ResumoPeriodo calcularPeriodo(java.util.function.Function<LocalDate, Contrato> contratoDoDia,
                                         LocalDate inicio, LocalDate fim, List<Marcacao> marcacoes,
                                         Calendario calendario) {
        if (fim.isBefore(inicio)) {
            throw new IllegalArgumentException("fim do período antes do início");
        }
        Map<LocalDate, List<Marcacao>> porDia = marcacoes.stream()
                .collect(Collectors.groupingBy(m -> {
                    LocalDate local = LocalDate.ofInstant(m.momento(), zona);
                    return contratoDoDia.apply(local).diaDaMarcacao(m.momento(), zona);
                }));

        List<JornadaDia> dias = new ArrayList<>();
        Instant saidaAnterior = null;
        for (LocalDate d = inicio; !d.isAfter(fim); d = d.plusDays(1)) {
            JornadaDia dia = calcularDia(contratoDoDia.apply(d), d, porDia.getOrDefault(d, List.of()),
                    calendario.em(d).orElse(null));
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

    /** Segundos de [de, ate] entre 22 h e 5 h, mais a prorrogação depois das 5 h se o trecho vinha da noite. */
    long segundosNoturnos(Instant de, Instant ate) {
        if (!ate.isAfter(de)) {
            return 0;
        }
        long total = 0;
        boolean vinhaDaNoite = false;
        LocalDate dia = LocalDate.ofInstant(de, zona).minusDays(1);
        LocalDate ultimo = LocalDate.ofInstant(ate, zona);
        for (; !dia.isAfter(ultimo); dia = dia.plusDays(1)) {
            Instant noiteIni = dia.atTime(22, 0).atZone(zona).toInstant();
            Instant noiteFim = dia.plusDays(1).atTime(5, 0).atZone(zona).toInstant();
            Instant a = de.isAfter(noiteIni) ? de : noiteIni;
            Instant b = ate.isBefore(noiteFim) ? ate : noiteFim;
            if (b.isAfter(a)) {
                total += Duration.between(a, b).getSeconds();
                // Súmula 60, II: cumprida a jornada noturna e prorrogada, a prorrogação também é noturna.
                vinhaDaNoite = !b.isBefore(noiteFim);
            }
            if (vinhaDaNoite && ate.isAfter(noiteFim)) {
                Instant proximaNoite = dia.plusDays(1).atTime(22, 0).atZone(zona).toInstant();
                Instant fimProrrogacao = ate.isBefore(proximaNoite) ? ate : proximaNoite;
                total += Duration.between(noiteFim, fimProrrogacao).getSeconds();
                vinhaDaNoite = false;
            }
        }
        return total;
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
