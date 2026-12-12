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
public record PontoProperties(Jwt jwt, Bootstrap bootstrap, Biometria biometria, Dados dados, Rep rep) {

    public PontoProperties {
        dados = dados == null ? new Dados(null) : dados;
        rep = rep == null ? new Rep(null, null, null, null, null, null, null, null) : rep;
    }

    /** @param chave AES-256 em base64 para dados pessoais reversíveis (hoje, só o CPF). Diferente da biométrica. */
    public record Dados(String chave) {

        public Dados {
            chave = Biometria.validarChave(chave, "ponto.dados.chave (PONTO_CHAVE_DADOS)");
        }

        public byte[] chaveBytes() {
            return java.util.Base64.getDecoder().decode(chave.trim());
        }
    }

    /**
     * Identificação do programa como REP-P (Portaria MTP 671/2021) e do certificado que assina AFD, AEJ e comprovantes.
     *
     * @param inpi              número de registro do programa no INPI (17 dígitos; vazio até o registro sair)
     * @param desenvolvedorCnpj CNPJ de quem desenvolve o programa
     * @param certificado       caminho do .p12/.pfx ICP-Brasil (vazio: arquivos saem sem assinatura, só para teste)
     */
    public record Rep(String inpi, String desenvolvedorCnpj, String desenvolvedorNome, String desenvolvedorEmail,
                      String programaNome, String programaVersao, String certificado, String certificadoSenha) {

        public Rep {
            inpi = inpi == null ? "" : inpi.replaceAll("\\D", "");
            desenvolvedorCnpj = desenvolvedorCnpj == null ? "" : desenvolvedorCnpj.replaceAll("\\D", "");
            desenvolvedorNome = desenvolvedorNome == null || desenvolvedorNome.isBlank() ? "" : desenvolvedorNome.trim();
            desenvolvedorEmail = desenvolvedorEmail == null ? "" : desenvolvedorEmail.trim();
            programaNome = programaNome == null || programaNome.isBlank() ? "Ponto Eletrônico" : programaNome.trim();
            programaVersao = programaVersao == null || programaVersao.isBlank() ? "0.8.0" : programaVersao.trim();
            certificado = certificado == null ? "" : certificado.trim();
            certificadoSenha = certificadoSenha == null ? "" : certificadoSenha;
        }

        public boolean assina() {
            return !certificado.isBlank();
        }
    }

    /**
     * @param chave   AES-256 em base64 (32 bytes) para cifrar os templates faciais. Guardar fora do banco e do git.
     * @param limiar  distância euclidiana máxima para considerar o mesmo rosto (0,5 é mais rígido que o usual 0,6)
     */
    public record Biometria(String chave, Double limiar) {

        public Biometria {
            chave = validarChave(chave, "ponto.biometria.chave (PONTO_CHAVE_BIOMETRIA)");
            limiar = limiar == null ? 0.5 : limiar;
        }

        static String validarChave(String chave, String nome) {
            if (chave == null || chave.isBlank()) {
                throw new IllegalStateException(nome + " é obrigatória: 32 bytes em base64 (openssl rand -base64 32)");
            }
            byte[] bytes;
            try {
                bytes = java.util.Base64.getDecoder().decode(chave.trim());
            } catch (IllegalArgumentException e) {
                throw new IllegalStateException(nome + " não é base64 válido");
            }
            if (bytes.length != 32) {
                throw new IllegalStateException(nome + " precisa ter 32 bytes (AES-256)");
            }
            return chave;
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
