package br.com.pontoeletronico.jornada;

import java.time.LocalDate;
import java.util.List;

/**
 * Fechamento de um período para o banco de horas (fase 7).
 * Só é fechável sem pendências: dias inconsistentes precisam de ajuste aprovado antes.
 */
public record FechamentoPeriodo(ResumoPeriodo resumo,
                                long saldoAnteriorMin,
                                long saldoFinalMin,
                                List<Pendencia> pendencias) {

    public record Pendencia(LocalDate data, String motivo) {
    }

    public FechamentoPeriodo {
        pendencias = List.copyOf(pendencias);
    }

    public boolean fechavel() {
        return pendencias.isEmpty();
    }
}
