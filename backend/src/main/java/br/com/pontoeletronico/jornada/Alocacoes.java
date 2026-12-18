package br.com.pontoeletronico.jornada;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Tempo em cada projeto (fase 6, RF11): a alocação escolhida pelo colaborador vale até ele trocar de projeto, mas só
 * conta o tempo em que ele estava trabalhando pelas marcações (almoço e tempo fora da jornada não entram). Código puro.
 */
public final class Alocacoes {

    public record Periodo(Instant inicio, Instant fim) {
    }

    /** @param fim null enquanto o colaborador não trocou de projeto */
    public record Alocacao(UUID projetoId, Instant inicio, Instant fim) {
    }

    private Alocacoes() {
    }

    /**
     * Um trecho aberto há mais que isso foi esquecido (sem saída): não conta, como no cálculo da jornada, que marca o
     * dia como sem saída até o RH ajustar. Cobre o maior turno (12x36) com folga.
     */
    static final Duration TRECHO_MAXIMO = Duration.ofHours(16);

    /**
     * Trechos trabalhados segundo as marcações: abre em ENTRADA e ALMOCO_FIM, fecha em ALMOCO_INICIO e SAIDA.
     * Trecho ainda aberto vai até {@code agora}. Marcação fora de ordem é ignorada (o cálculo da jornada sinaliza);
     * trecho sem fechamento por mais de 16 h (saída esquecida) não vira tempo trabalhado.
     */
    public static List<Periodo> periodosTrabalhados(List<Marcacao> marcacoes, Instant agora) {
        List<Periodo> periodos = new ArrayList<>();
        Instant aberto = null;
        for (Marcacao m : marcacoes.stream().sorted(Comparator.comparing(Marcacao::momento)).toList()) {
            if (aberto != null && Duration.between(aberto, m.momento()).compareTo(TRECHO_MAXIMO) > 0) {
                aberto = null; // saída esquecida: o trecho anterior não conta
            }
            switch (m.tipo()) {
                case ENTRADA, ALMOCO_FIM -> {
                    if (aberto == null) {
                        aberto = m.momento();
                    }
                }
                case ALMOCO_INICIO, SAIDA -> {
                    if (aberto != null) {
                        if (m.momento().isAfter(aberto)) {
                            periodos.add(new Periodo(aberto, m.momento()));
                        }
                        aberto = null;
                    }
                }
            }
        }
        if (aberto != null && agora.isAfter(aberto) && Duration.between(aberto, agora).compareTo(TRECHO_MAXIMO) <= 0) {
            periodos.add(new Periodo(aberto, agora));
        }
        return periodos;
    }

    /** Minutos trabalhados em cada projeto: interseção de cada alocação com os trechos trabalhados. */
    public static Map<UUID, Long> minutosPorProjeto(List<Alocacao> alocacoes, List<Periodo> trabalhados, Instant agora) {
        Map<UUID, Long> segundos = new LinkedHashMap<>();
        for (Alocacao a : alocacoes) {
            Instant fimAlocacao = a.fim() == null ? agora : a.fim();
            for (Periodo p : trabalhados) {
                Instant inicio = a.inicio().isAfter(p.inicio()) ? a.inicio() : p.inicio();
                Instant fim = fimAlocacao.isBefore(p.fim()) ? fimAlocacao : p.fim();
                if (fim.isAfter(inicio)) {
                    segundos.merge(a.projetoId(), Duration.between(inicio, fim).toSeconds(), Long::sum);
                }
            }
        }
        Map<UUID, Long> minutos = new LinkedHashMap<>();
        segundos.forEach((projeto, s) -> minutos.put(projeto, s / 60));
        return minutos;
    }
}
