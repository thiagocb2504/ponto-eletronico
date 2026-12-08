package br.com.pontoeletronico.jornada;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/** Uma marcação de ponto válida (já sem as desconsideradas por ajuste aprovado). */
public record Marcacao(UUID id, TipoRegistro tipo, Instant momento) {

    public Marcacao {
        Objects.requireNonNull(tipo, "tipo");
        Objects.requireNonNull(momento, "momento");
    }

    public static Marcacao de(TipoRegistro tipo, Instant momento) {
        return new Marcacao(UUID.randomUUID(), tipo, momento);
    }
}
