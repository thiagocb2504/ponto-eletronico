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

    /** Horas extras por adicional: domingo de folga e feriado trabalhados = 100% (Lei 605/1949); o resto = 50%. */
    public record Adicionais(long extras50Min, long extras100Min) {
    }

    public Adicionais adicionais() {
        long cinquenta = 0;
        long cem = 0;
        for (JornadaDia dia : dias) {
            if (dia.parcial()) {
                continue;
            }
            boolean dobrado = dia.tipoDia() == TipoDia.FERIADO
                    || (dia.data().getDayOfWeek() == java.time.DayOfWeek.SUNDAY && dia.previstoMin() == 0);
            if (dobrado) {
                cem += dia.extrasMin();
            } else {
                cinquenta += dia.extrasMin();
            }
        }
        return new Adicionais(cinquenta, cem);
    }

    /** Minutos noturnos (hora reduzida) dos dias fechados: base do adicional noturno de 20% (CLT art. 73). */
    public long noturnoMin() {
        return dias.stream().filter(d -> !d.parcial()).mapToLong(JornadaDia::noturnoMin).sum();
    }

    /** Quantos dias do período são deste tipo (ex.: dias de férias). */
    public long dias(TipoDia tipo) {
        return dias.stream().filter(d -> d.tipoDia() == tipo).count();
    }

    public long abonadoMin(TipoDia tipo) {
        return dias.stream().filter(d -> d.tipoDia() == tipo).mapToLong(JornadaDia::abonadoMin).sum();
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
