package br.com.pontoeletronico.jornada;

import java.time.LocalDate;
import java.util.List;

/** Totais de um período (RF04, RF09). Dias parciais (hoje, em andamento) não entram no saldo. */
public record ResumoPeriodo(LocalDate inicio,
                            LocalDate fim,
                            long trabalhadoMin,
                            long previstoMin,
                            long extrasMin,
                            long saldoMin,
                            int faltas,
                            int atrasos,
                            int diasComInconsistencia,
                            List<JornadaDia> dias) {

    public ResumoPeriodo {
        dias = List.copyOf(dias);
    }

    public static ResumoPeriodo de(LocalDate inicio, LocalDate fim, List<JornadaDia> dias) {
        long trabalhado = 0;
        long previsto = 0;
        long extras = 0;
        long saldo = 0;
        int faltas = 0;
        int atrasos = 0;
        int inconsistentes = 0;
        for (JornadaDia dia : dias) {
            trabalhado += dia.trabalhadoMin();
            previsto += dia.previstoMin();
            if (!dia.parcial()) {
                extras += dia.extrasMin();
                saldo += dia.saldoMin();
            }
            if (dia.falta()) {
                faltas++;
            }
            if (dia.ocorrencias().contains(Ocorrencia.ATRASO)) {
                atrasos++;
            }
            if (dia.temInconsistencia()) {
                inconsistentes++;
            }
        }
        return new ResumoPeriodo(inicio, fim, trabalhado, previsto, extras, saldo, faltas, atrasos,
                inconsistentes, dias);
    }
}
