package br.com.pontoeletronico.jornada;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/**
 * Resultado do cálculo de um dia. Todos os tempos em minutos.
 *
 * @param previstoMin  jornada esperada no dia (0 em folga, fora do contrato, futuro ou dia em andamento)
 * @param saldoMin     trabalhado - previsto, já com a tolerância diária aplicada
 * @param parcial      dia de hoje com jornada ainda aberta: o saldo não entra nos totais
 */
public record JornadaDia(LocalDate data,
                         long trabalhadoMin,
                         long intervaloMin,
                         long previstoMin,
                         long saldoMin,
                         long extrasMin,
                         long atrasoMin,
                         boolean parcial,
                         Instant primeiraEntrada,
                         Instant ultimaSaida,
                         List<Ocorrencia> ocorrencias) {

    public JornadaDia {
        ocorrencias = List.copyOf(ocorrencias);
    }

    public boolean falta() {
        return ocorrencias.contains(Ocorrencia.FALTA);
    }

    public boolean temInconsistencia() {
        return ocorrencias.stream().anyMatch(Ocorrencia::inconsistencia);
    }

    JornadaDia comOcorrencia(Ocorrencia ocorrencia) {
        if (ocorrencias.contains(ocorrencia)) {
            return this;
        }
        List<Ocorrencia> novas = new ArrayList<>(ocorrencias);
        novas.add(ocorrencia);
        return new JornadaDia(data, trabalhadoMin, intervaloMin, previstoMin, saldoMin, extrasMin,
                atrasoMin, parcial, primeiraEntrada, ultimaSaida, novas);
    }
}
