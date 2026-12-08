package br.com.pontoeletronico.config;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configurações do sistema (prefixo {@code ponto}).
 *
 * @param jwt       segredo HMAC e validade dos tokens
 * @param bootstrap empresa e conta de RH criadas na primeira subida (opcional)
 */
@ConfigurationProperties(prefix = "ponto")
public record PontoProperties(Jwt jwt, Bootstrap bootstrap, Biometria biometria) {

    /**
     * @param chave   AES-256 em base64 (32 bytes) para cifrar os templates faciais. Guardar fora do banco e do git.
     * @param limiar  distância euclidiana máxima para considerar o mesmo rosto (0,5 é mais rígido que o usual 0,6)
     */
    public record Biometria(String chave, Double limiar) {

        public Biometria {
            if (chave == null || chave.isBlank()) {
                throw new IllegalStateException("ponto.biometria.chave (PONTO_CHAVE_BIOMETRIA) é obrigatória: 32 bytes em base64");
            }
            byte[] bytes;
            try {
                bytes = java.util.Base64.getDecoder().decode(chave.trim());
            } catch (IllegalArgumentException e) {
                throw new IllegalStateException("PONTO_CHAVE_BIOMETRIA não é base64 válido");
            }
            if (bytes.length != 32) {
                throw new IllegalStateException("PONTO_CHAVE_BIOMETRIA precisa ter 32 bytes (AES-256)");
            }
            limiar = limiar == null ? 0.5 : limiar;
        }

        public byte[] chaveBytes() {
            return java.util.Base64.getDecoder().decode(chave.trim());
        }
    }

    public record Jwt(String segredo, Duration validadePainel, Duration validadeDispositivo) {

        public Jwt {
            if (segredo == null || segredo.getBytes(StandardCharsets.UTF_8).length < 32) {
                throw new IllegalStateException(
                        "ponto.jwt.segredo (PONTO_JWT_SEGREDO) precisa ter ao menos 32 bytes");
            }
            validadePainel = validadePainel == null ? Duration.ofHours(8) : validadePainel;
            validadeDispositivo = validadeDispositivo == null ? Duration.ofHours(12) : validadeDispositivo;
        }
    }

    public record Bootstrap(String empresaNome, String empresaCnpj, String fusoHorario,
                            String rhNome, String rhEmail, String rhSenha) {

        public boolean configurado() {
            return empresaCnpj != null && !empresaCnpj.isBlank() && rhEmail != null && !rhEmail.isBlank()
                    && rhSenha != null && !rhSenha.isBlank();
        }
    }
}
