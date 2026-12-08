package br.com.pontoeletronico.seguranca;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

/**
 * Tokens de dispositivo: 256 bits aleatórios. Como têm alta entropia, SHA-256 basta para guardá-los
 * (Argon2 é para segredos de baixa entropia como senha e PIN).
 */
public final class HashToken {

    private static final SecureRandom ALEATORIO = new SecureRandom();

    private HashToken() {
    }

    public static String novoToken() {
        byte[] bytes = new byte[32];
        ALEATORIO.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static String sha256(String valor) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(valor.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Comparação em tempo constante. */
    public static boolean confere(String valor, String hashEsperado) {
        return MessageDigest.isEqual(sha256(valor).getBytes(StandardCharsets.UTF_8),
                hashEsperado.getBytes(StandardCharsets.UTF_8));
    }
}
