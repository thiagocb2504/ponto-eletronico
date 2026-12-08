package br.com.pontoeletronico.seguranca;

import br.com.pontoeletronico.dominio.Perfil;
import br.com.pontoeletronico.api.ErroApi;
import java.util.UUID;
import org.springframework.security.oauth2.jwt.Jwt;

/**
 * Quem está chamando a API, extraído do JWT. É a única fonte de {@code empresaId} para filtrar
 * consultas: nunca use um id de empresa vindo do cliente.
 *
 * @param colaboradorId  presente se o usuário bate ponto
 * @param dispositivoId  presente se o token foi emitido num navegador autorizado (pode registrar ponto)
 */
public record UsuarioAutenticado(UUID usuarioId, UUID empresaId, Perfil perfil, UUID colaboradorId,
                                 UUID dispositivoId) {

    static final String CLAIM_EMPRESA = "empresa";
    static final String CLAIM_PERFIL = "perfil";
    static final String CLAIM_COLABORADOR = "colaborador";
    static final String CLAIM_DISPOSITIVO = "dispositivo";

    public static UsuarioAutenticado de(Jwt jwt) {
        return new UsuarioAutenticado(
                UUID.fromString(jwt.getSubject()),
                UUID.fromString(jwt.getClaimAsString(CLAIM_EMPRESA)),
                Perfil.valueOf(jwt.getClaimAsString(CLAIM_PERFIL)),
                uuidOuNulo(jwt.getClaimAsString(CLAIM_COLABORADOR)),
                uuidOuNulo(jwt.getClaimAsString(CLAIM_DISPOSITIVO)));
    }

    public boolean rh() {
        return perfil == Perfil.RH;
    }

    /** Id do colaborador de quem está logado; falha se a conta não bate ponto. */
    public UUID exigirColaborador() {
        if (colaboradorId == null) {
            throw ErroApi.proibido("Esta conta não tem registro de colaborador");
        }
        return colaboradorId;
    }

    public UUID exigirDispositivo() {
        if (dispositivoId == null) {
            throw ErroApi.proibido("O ponto só pode ser registrado num computador autorizado pelo RH");
        }
        return dispositivoId;
    }

    private static UUID uuidOuNulo(String valor) {
        return valor == null ? null : UUID.fromString(valor);
    }
}
