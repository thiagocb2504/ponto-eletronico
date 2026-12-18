package br.com.pontoeletronico.jornada;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/**
 * Atividade agregada (fase 5): só o estado ATIVO/OCIOSO em trechos de tempo, nunca conteúdo (tela, tecla, aba ou URL).
 * Junta trechos ociosos seguidos numa ociosidade e marca alerta quando ela passa de 25 minutos (RF04, RF10).
 * Código puro, sem Spring.
 */
public final class Atividade {

    /** Ociosidade acima disso vira alerta (decisão do projeto: só alerta, não entra em avaliação). */
    public static final Duration LIMITE_ALERTA = Duration.ofMinutes(25);

    /** Buraco tolerado entre dois trechos ociosos para tratá-los como a mesma ociosidade (envio em lotes). */
    static final Duration EMENDA = Duration.ofMinutes(2);

    public enum Estado { ATIVO, OCIOSO }

    public enum Justificativa { REUNIAO, CHAMADA, PAUSA, OUTRO }

    public record Trecho(Instant inicio, Instant fim, Estado estado, Justificativa justificativa, String texto) {
        public Trecho {
            if (!fim.isAfter(inicio)) {
                throw new IllegalArgumentException("Trecho de atividade sem duração");
            }
        }

        public static Trecho de(Instant inicio, Instant fim, Estado estado) {
            return new Trecho(inicio, fim, estado, null, null);
        }
    }

    /** Ociosidade contínua (um ou mais trechos ociosos emendados). */
    public record Ociosidade(Instant inicio, Instant fim, long minutos, boolean alerta, Justificativa justificativa,
                             String texto) {
    }

    public record Dia(LocalDate data, long ativoMin, long ociosoMin, List<Ociosidade> alertas) {
    }

    /**
     * @param mediaOciosaDiaMin média de minutos ociosos por dia com medição (0 sem medição)
     * @param alertasPendentes  alertas ainda sem justificativa do colaborador (RF05)
     */
    public record Resumo(List<Dia> dias, long ativoMin, long ociosoMin, long mediaOciosaDiaMin, int alertas,
                         int alertasPendentes) {
    }

    private Atividade() {
    }

    /** Resumo por dia (no fuso da empresa, pelo início de cada trecho) e totais do período. */
    public static Resumo resumir(List<Trecho> trechos, ZoneId zona) {
        List<Trecho> limpos = semSobreposicao(trechos);
        Map<LocalDate, long[]> segundos = new TreeMap<>();
        Map<LocalDate, List<Ociosidade>> alertasPorDia = new TreeMap<>();
        for (Trecho t : limpos) {
            long[] soma = segundos.computeIfAbsent(LocalDate.ofInstant(t.inicio(), zona), d -> new long[2]);
            soma[t.estado() == Estado.ATIVO ? 0 : 1] += Duration.between(t.inicio(), t.fim()).toSeconds();
        }
        for (Ociosidade o : ociosidades(limpos)) {
            if (o.alerta()) {
                alertasPorDia.computeIfAbsent(LocalDate.ofInstant(o.inicio(), zona), d -> new ArrayList<>()).add(o);
            }
        }
        List<Dia> dias = new ArrayList<>();
        long ativo = 0;
        long ocioso = 0;
        int alertas = 0;
        int pendentes = 0;
        for (Map.Entry<LocalDate, long[]> e : segundos.entrySet()) {
            long a = e.getValue()[0] / 60;
            long o = e.getValue()[1] / 60;
            List<Ociosidade> doDia = alertasPorDia.getOrDefault(e.getKey(), List.of());
            dias.add(new Dia(e.getKey(), a, o, doDia));
            ativo += a;
            ocioso += o;
            alertas += doDia.size();
            pendentes += (int) doDia.stream().filter(x -> x.justificativa() == null).count();
        }
        long media = dias.isEmpty() ? 0 : Math.round((double) ocioso / dias.size());
        return new Resumo(dias, ativo, ocioso, media, alertas, pendentes);
    }

    /** Ociosidades contínuas, com alerta nas que passam de {@link #LIMITE_ALERTA}. */
    public static List<Ociosidade> ociosidades(List<Trecho> trechos) {
        List<Ociosidade> resultado = new ArrayList<>();
        Instant inicio = null;
        Instant fim = null;
        Justificativa justificativa = null;
        String texto = null;
        for (Trecho t : semSobreposicao(trechos)) {
            if (t.estado() != Estado.OCIOSO) {
                if (inicio != null) {
                    resultado.add(ociosidade(inicio, fim, justificativa, texto));
                    inicio = null;
                }
                continue;
            }
            if (inicio != null && Duration.between(fim, t.inicio()).compareTo(EMENDA) <= 0) {
                fim = t.fim();
                if (justificativa == null) {
                    justificativa = t.justificativa();
                    texto = t.texto();
                }
            } else {
                if (inicio != null) {
                    resultado.add(ociosidade(inicio, fim, justificativa, texto));
                }
                inicio = t.inicio();
                fim = t.fim();
                justificativa = t.justificativa();
                texto = t.texto();
            }
        }
        if (inicio != null) {
            resultado.add(ociosidade(inicio, fim, justificativa, texto));
        }
        return resultado;
    }

    private static Ociosidade ociosidade(Instant inicio, Instant fim, Justificativa justificativa, String texto) {
        Duration d = Duration.between(inicio, fim);
        return new Ociosidade(inicio, fim, d.toMinutes(), d.compareTo(LIMITE_ALERTA) > 0, justificativa, texto);
    }

    /** Ordena e corta sobreposições (dois navegadores ou reenvio): o tempo nunca é contado duas vezes. */
    static List<Trecho> semSobreposicao(List<Trecho> trechos) {
        List<Trecho> ordenados = trechos.stream().sorted(Comparator.comparing(Trecho::inicio)).toList();
        List<Trecho> resultado = new ArrayList<>();
        Instant cursor = Instant.MIN;
        for (Trecho t : ordenados) {
            Instant inicio = t.inicio().isBefore(cursor) ? cursor : t.inicio();
            if (t.fim().isAfter(inicio)) {
                resultado.add(new Trecho(inicio, t.fim(), t.estado(), t.justificativa(), t.texto()));
                cursor = t.fim();
            }
        }
        return resultado;
    }
}
