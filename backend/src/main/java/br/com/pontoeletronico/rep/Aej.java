package br.com.pontoeletronico.rep;

import static br.com.pontoeletronico.rep.Leiaute.data;
import static br.com.pontoeletronico.rep.Leiaute.dataHora;
import static br.com.pontoeletronico.rep.Leiaute.limpar;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

/**
 * Arquivo Eletrônico de Jornada (AEJ), leiaute "002" do MTE (Portaria MTP 671/2021): campos separados por "|",
 * ISO-8859-1, CR LF. Código puro; o {@code RepService} monta os dados a partir do cálculo da jornada.
 */
public final class Aej {

    public static final String VERSAO = "002";
    private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HHmm");

    public record Cabecalho(String cnpj, String cnoCaepf, String razaoSocial, LocalDate inicio, LocalDate fim,
                            Instant geradoEm, String inpi) {
    }

    public record Vinculo(int id, String cpf, String nome) {
    }

    /** Horário contratual: pares entrada/saída; {@code duracaoMin} já com a hora noturna reduzida. */
    public record Horario(String codigo, long duracaoMin, List<LocalTime> pares) {
    }

    public enum TipoMarcacao { E, S, D }

    public enum Fonte { O, I, P, X, T }

    public record Marcacao(int vinculo, Instant momento, TipoMarcacao tipo, int sequencia, Fonte fonte,
                           String codigoHorario, String motivo) {
    }

    /** Tipo 07: 1 DSR, 2 falta não justificada, 3 banco de horas (1 inclusão, 2 compensação), 4 folga de feriado. */
    public record Ausencia(int vinculo, int tipo, LocalDate data, Long minutos, Integer movimentoBanco) {
    }

    public record Programa(String nome, String versao, String desenvolvedorCnpj, String desenvolvedorNome,
                           String email) {
    }

    private Aej() {
    }

    public static String nomeArquivo(String cnpj, LocalDate inicio, LocalDate fim) {
        return "AEJ_" + cnpj + "_" + data(inicio) + "_" + data(fim) + ".txt";
    }

    public static String gerar(Cabecalho cab, List<Vinculo> vinculos, List<Horario> horarios,
                               List<Marcacao> marcacoes, List<Ausencia> ausencias, Programa programa, ZoneId zona) {
        StringBuilder sb = new StringBuilder();
        String cno = "";
        String caepf = "";
        if (cab.cnoCaepf() != null && !cab.cnoCaepf().isBlank()) {
            if (cab.cnoCaepf().length() == 12) cno = cab.cnoCaepf();
            else caepf = cab.cnoCaepf();
        }
        linha(sb, "01", "1", cab.cnpj(), caepf, cno, cab.razaoSocial(), data(cab.inicio()), data(cab.fim()),
                dataHora(cab.geradoEm(), zona), VERSAO);
        linha(sb, "02", "1", "3", cab.inpi());
        for (Vinculo v : vinculos) {
            linha(sb, "03", Integer.toString(v.id()), v.cpf() == null ? "" : v.cpf(), v.nome());
        }
        for (Horario h : horarios) {
            List<String> campos = new ArrayList<>(List.of("04", h.codigo(), Long.toString(h.duracaoMin())));
            h.pares().forEach(t -> campos.add(HORA.format(t)));
            linha(sb, campos.toArray(String[]::new));
        }
        for (Marcacao m : marcacoes) {
            boolean original = m.fonte() == Fonte.O;
            boolean primeiraEntrada = m.tipo() == TipoMarcacao.E && m.sequencia() == 1;
            linha(sb, "05", Integer.toString(m.vinculo()), dataHora(m.momento(), zona), original ? "1" : "",
                    m.tipo().name(), Integer.toString(m.sequencia()), m.fonte().name(),
                    primeiraEntrada && m.codigoHorario() != null ? m.codigoHorario() : "",
                    m.motivo() == null ? "" : m.motivo());
        }
        for (Ausencia a : ausencias) {
            linha(sb, "07", Integer.toString(a.vinculo()), Integer.toString(a.tipo()), data(a.data()),
                    a.minutos() == null ? "" : Long.toString(a.minutos()),
                    a.movimentoBanco() == null ? "" : Integer.toString(a.movimentoBanco()));
        }
        linha(sb, "08", programa.nome(), programa.versao(), "1", programa.desenvolvedorCnpj(),
                programa.desenvolvedorNome(), programa.email());
        linha(sb, "99", "1", "1", Integer.toString(vinculos.size()), Integer.toString(horarios.size()),
                Integer.toString(marcacoes.size()), "0", Integer.toString(ausencias.size()), "1");
        sb.append(Leiaute.linhaAssinatura()).append(Leiaute.FIM_DE_LINHA);
        return sb.toString();
    }

    private static void linha(StringBuilder sb, String... campos) {
        for (int i = 0; i < campos.length; i++) {
            if (i > 0) sb.append('|');
            String valor = limpar(campos[i]);
            sb.append(valor.length() > 150 ? valor.substring(0, 150) : valor);
        }
        sb.append(Leiaute.FIM_DE_LINHA);
    }

    /** Horário contratual de uma escala: entrada prevista, carga e intervalo mínimo da CLT art. 71. */
    public static Horario horarioDa(String codigo, LocalTime entrada, long cargaMin, boolean noturna,
                                    boolean intervaloIndenizado) {
        // Na noturna, a carga vem em hora reduzida: o relógio anda 7/8 dela.
        long relogioMin = noturna ? cargaMin * 7 / 8 : cargaMin;
        long intervalo = intervaloIndenizado ? 0 : relogioMin > 360 ? 60 : relogioMin > 240 ? 15 : 0;
        List<LocalTime> pares = new ArrayList<>();
        if (intervalo == 0) {
            pares.add(entrada);
            pares.add(entrada.plusMinutes(relogioMin));
        } else {
            long primeiraParte = Math.min(240, relogioMin);
            pares.add(entrada);
            pares.add(entrada.plusMinutes(primeiraParte));
            pares.add(entrada.plusMinutes(primeiraParte + intervalo));
            pares.add(entrada.plusMinutes(relogioMin + intervalo));
        }
        return new Horario(codigo, cargaMin, pares);
    }
}
