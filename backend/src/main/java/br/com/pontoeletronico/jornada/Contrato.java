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
 */
public record Contrato(int cargaDiariaMinutos,
                       Set<DayOfWeek> diasTrabalho,
                       LocalTime entradaPrevista,
                       LocalDate admissao,
                       LocalDate desligamento) {

    public static final Set<DayOfWeek> SEGUNDA_A_SEXTA = EnumSet.range(DayOfWeek.MONDAY, DayOfWeek.FRIDAY);

    public Contrato {
        if (cargaDiariaMinutos < 0) {
            throw new IllegalArgumentException("carga diária negativa");
        }
        Objects.requireNonNull(admissao, "admissao");
        diasTrabalho = diasTrabalho == null || diasTrabalho.isEmpty()
                ? EnumSet.noneOf(DayOfWeek.class)
                : EnumSet.copyOf(diasTrabalho);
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
        return vigenteEm(data) && diasTrabalho.contains(data.getDayOfWeek());
    }
}
