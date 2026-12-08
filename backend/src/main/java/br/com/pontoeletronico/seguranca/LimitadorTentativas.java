package br.com.pontoeletronico.seguranca;

import br.com.pontoeletronico.api.ErroApi;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Bloqueia a chave (e-mail ou serial do dispositivo) após 5 falhas em 15 minutos.
 * Em memória: suficiente para uma instância no piloto. Com várias instâncias, mover para o banco ou Redis.
 */
@Component
public class LimitadorTentativas {

    static final int MAXIMO_FALHAS = 5;
    static final Duration JANELA = Duration.ofMinutes(15);

    private record Janela(Instant inicio, int falhas) {
    }

    private final Map<String, Janela> falhas = new ConcurrentHashMap<>();
    private final Clock relogio;

    public LimitadorTentativas(Clock relogio) {
        this.relogio = relogio;
    }

    public void verificar(String chave) {
        Janela janela = falhas.get(chave);
        if (janela != null && !expirou(janela) && janela.falhas() >= MAXIMO_FALHAS) {
            throw ErroApi.muitasTentativas();
        }
    }

    public void registrarFalha(String chave) {
        falhas.compute(chave, (k, atual) -> atual == null || expirou(atual)
                ? new Janela(relogio.instant(), 1)
                : new Janela(atual.inicio(), atual.falhas() + 1));
    }

    public void registrarSucesso(String chave) {
        falhas.remove(chave);
    }

    private boolean expirou(Janela janela) {
        return janela.inicio().plus(JANELA).isBefore(relogio.instant());
    }
}
