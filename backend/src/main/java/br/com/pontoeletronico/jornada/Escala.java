package br.com.pontoeletronico.jornada;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.EnumSet;
import java.util.Set;

/**
 * Escalas que o RH pode atribuir a cada colaborador (ADR 0018). A 8 h 5x2 continua sendo o padrão.
 *
 * <p>Os valores seguem a CLT e precisam ser conferidos pelo contador do cliente:
 * <ul>
 *   <li>6x1: 44 h semanais (CF art. 7º, XIII) em 6 dias = 7 h 20 por dia.</li>
 *   <li>12x36: CLT art. 59-A; o dia de trabalho alterna a partir da data de início do ciclo.</li>
 *   <li>Noturno: CLT art. 73; 22 h às 5 h com hora reduzida de 52 min 30 s, então 7 h de relógio valem 8 h.</li>
 * </ul>
 *
 * @param horasSemanais referência para relatórios
 * @param horasMensais  divisor do valor da hora na folha
 */
public enum Escala {

    PADRAO_8H_5X2("8 h por dia, segunda a sexta (5x2)", 480, Contrato.SEGUNDA_A_SEXTA, null,
            LocalTime.of(8, 0), false, 40, 200),
    SEIS_POR_UM("7 h 20 por dia, segunda a sábado (6x1)", 440, EnumSet.range(DayOfWeek.MONDAY, DayOfWeek.SATURDAY),
            null, LocalTime.of(8, 0), false, 44, 220),
    DOZE_POR_TRINTA_E_SEIS("12 h de trabalho por 36 h de descanso (12x36)", 720, null, new Ciclo(1, 1),
            LocalTime.of(7, 0), false, 42, 180),
    MEIO_PERIODO_6H("6 h por dia, segunda a sexta", 360, Contrato.SEGUNDA_A_SEXTA, null,
            LocalTime.of(8, 0), false, 30, 150),
    MEIO_PERIODO_4H("4 h por dia, segunda a sexta", 240, Contrato.SEGUNDA_A_SEXTA, null,
            LocalTime.of(8, 0), false, 20, 100),
    NOTURNO_5X2("Noturno, 22 h às 6 h com 1 h de intervalo, segunda a sexta", 480, Contrato.SEGUNDA_A_SEXTA, null,
            LocalTime.of(22, 0), true, 40, 200);

    /** Dias de trabalho seguidos de dias de folga, repetidos a partir de uma data de início. */
    public record Ciclo(int diasTrabalho, int diasFolga) {

        public Ciclo {
            if (diasTrabalho < 1 || diasFolga < 1) {
                throw new IllegalArgumentException("ciclo precisa de ao menos 1 dia de trabalho e 1 de folga");
            }
        }

        public boolean trabalha(LocalDate inicio, LocalDate data) {
            long passo = java.time.temporal.ChronoUnit.DAYS.between(inicio, data);
            long posicao = Math.floorMod(passo, diasTrabalho + diasFolga);
            return posicao < diasTrabalho;
        }
    }

    private final String descricao;
    private final int cargaDiariaMinutos;
    private final Set<DayOfWeek> diasSemana;
    private final Ciclo ciclo;
    private final LocalTime entradaPadrao;
    private final boolean noturna;
    private final int horasSemanais;
    private final int horasMensais;

    Escala(String descricao, int cargaDiariaMinutos, Set<DayOfWeek> diasSemana, Ciclo ciclo,
           LocalTime entradaPadrao, boolean noturna, int horasSemanais, int horasMensais) {
        this.descricao = descricao;
        this.cargaDiariaMinutos = cargaDiariaMinutos;
        this.diasSemana = diasSemana == null ? EnumSet.noneOf(DayOfWeek.class) : EnumSet.copyOf(diasSemana);
        this.ciclo = ciclo;
        this.entradaPadrao = entradaPadrao;
        this.noturna = noturna;
        this.horasSemanais = horasSemanais;
        this.horasMensais = horasMensais;
    }

    /**
     * @param entrada     entrada prevista (null: a padrão da escala)
     * @param inicioCiclo primeiro dia de trabalho do ciclo (obrigatório só em escala por ciclo)
     */
    public Contrato contrato(LocalTime entrada, LocalDate admissao, LocalDate desligamento, LocalDate inicioCiclo) {
        if (ciclo != null && inicioCiclo == null) {
            throw new IllegalArgumentException("escala " + name() + " precisa da data de início do ciclo");
        }
        return new Contrato(cargaDiariaMinutos, diasSemana, entrada != null ? entrada : entradaPadrao, admissao,
                desligamento, ciclo, inicioCiclo, noturna);
    }

    public String descricao() {
        return descricao;
    }

    public int cargaDiariaMinutos() {
        return cargaDiariaMinutos;
    }

    public Set<DayOfWeek> diasSemana() {
        return EnumSet.copyOf(diasSemana.isEmpty() ? EnumSet.noneOf(DayOfWeek.class) : diasSemana);
    }

    public Ciclo ciclo() {
        return ciclo;
    }

    public boolean porCiclo() {
        return ciclo != null;
    }

    public LocalTime entradaPadrao() {
        return entradaPadrao;
    }

    public boolean noturna() {
        return noturna;
    }

    public int horasSemanais() {
        return horasSemanais;
    }

    public int horasMensais() {
        return horasMensais;
    }
}
