package br.com.pontoeletronico.jornada;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.EnumSet;
import java.util.Objects;
import java.util.Set;

/**
 * Jornada contratual de um colaborador.
 *
 * @param cargaDiariaMinutos minutos esperados por dia de trabalho
 * @param diasTrabalho       dias da semana em que há jornada prevista
 * @param entradaPrevista    horário de entrada esperado (opcional; sem ele não se calcula atraso)
 * @param admissao           primeiro dia do contrato
 * @param desligamento       último dia do contrato (opcional)
 * @param ciclo              escala por ciclo (12x36); quando presente, substitui os dias da semana
 * @param inicioCiclo        primeiro dia de trabalho do ciclo
 * @param noturno            jornada que cruza a meia-noite: marcação antes do meio-dia pertence ao dia anterior
 */
public record Contrato(int cargaDiariaMinutos,
                       Set<DayOfWeek> diasTrabalho,
                       LocalTime entradaPrevista,
                       LocalDate admissao,
                       LocalDate desligamento,
                       Escala.Ciclo ciclo,
                       LocalDate inicioCiclo,
                       boolean noturno) {

    /** Hora em que o dia de trabalho de quem faz jornada noturna "vira". */
    public static final LocalTime VIRADA_NOTURNA = LocalTime.NOON;

    public static final Set<DayOfWeek> SEGUNDA_A_SEXTA = EnumSet.range(DayOfWeek.MONDAY, DayOfWeek.FRIDAY);

    public Contrato {
        if (cargaDiariaMinutos < 0) {
            throw new IllegalArgumentException("carga diária negativa");
        }
        Objects.requireNonNull(admissao, "admissao");
        diasTrabalho = diasTrabalho == null || diasTrabalho.isEmpty()
                ? EnumSet.noneOf(DayOfWeek.class)
                : EnumSet.copyOf(diasTrabalho);
        if (ciclo != null && inicioCiclo == null) {
            throw new IllegalArgumentException("escala por ciclo sem data de início");
        }
    }

    public Contrato(int cargaDiariaMinutos, Set<DayOfWeek> diasTrabalho, LocalTime entradaPrevista,
                    LocalDate admissao, LocalDate desligamento) {
        this(cargaDiariaMinutos, diasTrabalho, entradaPrevista, admissao, desligamento, null, null, false);
    }

    /** Dia de trabalho a que pertence um instante (na jornada noturna, a madrugada é do dia anterior). */
    public LocalDate diaDaMarcacao(java.time.Instant momento, java.time.ZoneId zona) {
        java.time.LocalDateTime local = java.time.LocalDateTime.ofInstant(momento, zona);
        return noturno && local.toLocalTime().isBefore(VIRADA_NOTURNA) ? local.toLocalDate().minusDays(1)
                : local.toLocalDate();
    }

    /** Converte o formato do banco ("1,2,3,4,5", ISO-8601) em dias da semana. */
    public static Set<DayOfWeek> diasDeTexto(String texto) {
        Set<DayOfWeek> dias = EnumSet.noneOf(DayOfWeek.class);
        if (texto == null || texto.isBlank()) {
            return dias;
        }
        for (String parte : texto.split(",")) {
            dias.add(DayOfWeek.of(Integer.parseInt(parte.trim())));
        }
        return dias;
    }

    public boolean vigenteEm(LocalDate data) {
        return !data.isBefore(admissao) && (desligamento == null || !data.isAfter(desligamento));
    }

    /** Dia com jornada prevista: dentro do contrato e em dia de trabalho. */
    public boolean diaDeTrabalho(LocalDate data) {
        if (!vigenteEm(data)) {
            return false;
        }
        return ciclo != null ? ciclo.trabalha(inicioCiclo, data) : diasTrabalho.contains(data.getDayOfWeek());
    }
}
