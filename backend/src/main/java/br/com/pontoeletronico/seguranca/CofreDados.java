package br.com.pontoeletronico.seguranca;

import br.com.pontoeletronico.config.PontoProperties;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Component;

/**
 * Cifra dados pessoais que precisam voltar ao texto (hoje só o CPF, exigido no comprovante, AFD e AEJ pela
 * Portaria MTP 671/2021). AES-256-GCM com o id do colaborador como AAD: o valor copiado para outra linha não decifra.
 * Chave própria (PONTO_CHAVE_DADOS), separada da biométrica. O login continua pelo hash Argon2id (ADR 0019).
 */
@Component
public class CofreDados {

    private static final int TAM_IV = 12;
    private static final int TAM_TAG_BITS = 128;

    private final SecretKeySpec chave;
    private final SecureRandom aleatorio = new SecureRandom();

    public CofreDados(PontoProperties propriedades) {
        this.chave = new SecretKeySpec(propriedades.dados().chaveBytes(), "AES");
    }

    public byte[] cifrarCpf(UUID colaboradorId, String cpf) {
        byte[] iv = new byte[TAM_IV];
        aleatorio.nextBytes(iv);
        try {
            Cipher cifra = Cipher.getInstance("AES/GCM/NoPadding");
            cifra.init(Cipher.ENCRYPT_MODE, chave, new GCMParameterSpec(TAM_TAG_BITS, iv));
            cifra.updateAAD(aad(colaboradorId));
            byte[] cifrado = cifra.doFinal(cpf.getBytes(StandardCharsets.US_ASCII));
            return ByteBuffer.allocate(TAM_IV + cifrado.length).put(iv).put(cifrado).array();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Falha ao cifrar o CPF", e);
        }
    }

    /** @return os 11 dígitos, ou null se não houver CPF guardado */
    public String decifrarCpf(UUID colaboradorId, byte[] dados) {
        if (dados == null) {
            return null;
        }
        try {
            Cipher cifra = Cipher.getInstance("AES/GCM/NoPadding");
            cifra.init(Cipher.DECRYPT_MODE, chave, new GCMParameterSpec(TAM_TAG_BITS, dados, 0, TAM_IV));
            cifra.updateAAD(aad(colaboradorId));
            return new String(cifra.doFinal(dados, TAM_IV, dados.length - TAM_IV), StandardCharsets.US_ASCII);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("CPF não pôde ser decifrado (chave trocada ou dado adulterado)", e);
        }
    }

    private static byte[] aad(UUID colaboradorId) {
        return ("ponto-cpf:" + colaboradorId).getBytes(StandardCharsets.UTF_8);
    }
}
