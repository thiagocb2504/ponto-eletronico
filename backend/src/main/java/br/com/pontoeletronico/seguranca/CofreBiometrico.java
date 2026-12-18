package br.com.pontoeletronico.seguranca;

import br.com.pontoeletronico.config.PontoProperties;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Component;

/**
 * Cifra os templates faciais (lista de vetores de 128 floats) com AES-256-GCM.
 * Formato: [12 bytes IV][texto cifrado + tag]. O id do colaborador entra como AAD: um template copiado para
 * outra linha do banco não decifra. A chave vem do ambiente (PONTO_CHAVE_BIOMETRIA), nunca do banco.
 */
@Component
public class CofreBiometrico {

    public static final int DIMENSAO = 128;
    private static final int TAM_IV = 12;
    private static final int TAM_TAG_BITS = 128;

    private final SecretKeySpec chave;
    private final SecureRandom aleatorio = new SecureRandom();

    public CofreBiometrico(PontoProperties propriedades) {
        this.chave = new SecretKeySpec(propriedades.biometria().chaveBytes(), "AES");
    }

    public byte[] cifrar(UUID colaboradorId, List<float[]> amostras) {
        ByteBuffer claro = ByteBuffer.allocate(amostras.size() * DIMENSAO * Float.BYTES);
        for (float[] a : amostras) {
            for (float v : a) claro.putFloat(v);
        }
        byte[] iv = new byte[TAM_IV];
        aleatorio.nextBytes(iv);
        try {
            Cipher cifra = Cipher.getInstance("AES/GCM/NoPadding");
            cifra.init(Cipher.ENCRYPT_MODE, chave, new GCMParameterSpec(TAM_TAG_BITS, iv));
            cifra.updateAAD(aad(colaboradorId));
            byte[] cifrado = cifra.doFinal(claro.array());
            return ByteBuffer.allocate(TAM_IV + cifrado.length).put(iv).put(cifrado).array();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Falha ao cifrar template facial", e);
        } finally {
            java.util.Arrays.fill(claro.array(), (byte) 0);
        }
    }

    public List<float[]> decifrar(UUID colaboradorId, byte[] dados) {
        try {
            Cipher cifra = Cipher.getInstance("AES/GCM/NoPadding");
            cifra.init(Cipher.DECRYPT_MODE, chave, new GCMParameterSpec(TAM_TAG_BITS, dados, 0, TAM_IV));
            cifra.updateAAD(aad(colaboradorId));
            ByteBuffer claro = ByteBuffer.wrap(cifra.doFinal(dados, TAM_IV, dados.length - TAM_IV));
            List<float[]> amostras = new ArrayList<>();
            while (claro.remaining() >= DIMENSAO * Float.BYTES) {
                float[] a = new float[DIMENSAO];
                for (int i = 0; i < DIMENSAO; i++) a[i] = claro.getFloat();
                amostras.add(a);
            }
            return amostras;
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Template facial não pôde ser decifrado (chave trocada ou dado adulterado)", e);
        }
    }

    /**
     * Impressão de um vetor (HMAC-SHA256 com a chave biométrica): identifica o mesmo vetor reenviado sem guardar nada
     * que permita reconstruí-lo. Usada só para recusar replay no login facial.
     */
    public byte[] impressao(UUID colaboradorId, List<Double> descritor) {
        try {
            javax.crypto.Mac mac = javax.crypto.Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(chave.getEncoded(), "HmacSHA256"));
            mac.update(colaboradorId.toString().getBytes(java.nio.charset.StandardCharsets.US_ASCII));
            java.nio.ByteBuffer buffer = java.nio.ByteBuffer.allocate(descritor.size() * Float.BYTES);
            descritor.forEach(v -> buffer.putFloat(v.floatValue()));
            return mac.doFinal(buffer.array());
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException("HMAC indisponível", e);
        }
    }

    public static double distancia(float[] a, float[] b) {
        double soma = 0;
        for (int i = 0; i < DIMENSAO; i++) {
            double d = a[i] - b[i];
            soma += d * d;
        }
        return Math.sqrt(soma);
    }

    private static byte[] aad(UUID colaboradorId) {
        return ("ponto-facial:" + colaboradorId).getBytes(StandardCharsets.UTF_8);
    }
}
