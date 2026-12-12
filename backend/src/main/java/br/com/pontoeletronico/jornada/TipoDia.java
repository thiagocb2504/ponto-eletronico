package br.com.pontoeletronico.jornada;

/**
 * O que o dia é para a jornada. Só TRABALHO (e ABONO parcial) tem jornada prevista; nos demais, não há falta e
 * o que for trabalhado vira saldo positivo (e alerta de trabalho em dia sem jornada).
 */
public enum TipoDia {
    TRABALHO,
    /** Dia fora da escala (sábado e domingo no 5x2). */
    FOLGA,
    FERIADO,
    FERIAS,
    /** Atestado médico: o dia é abonado. */
    ATESTADO,
    /** Abono do dia inteiro ou de algumas horas (ex.: consulta, doação de sangue). */
    ABONO,
    /** Licença (maternidade, paternidade, nojo, gala...). */
    LICENCA,
    /** Antes da admissão ou depois do desligamento. */
    FORA_DO_CONTRATO;

    /** Ausências justificadas: o dia não conta como falta nem como dia previsto. */
    public boolean ausencia() {
        return this == FERIAS || this == ATESTADO || this == ABONO || this == LICENCA;
    }
}
