package br.com.pontoeletronico.seguranca;

import br.com.pontoeletronico.config.PontoProperties;
import br.com.pontoeletronico.dominio.Usuario;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Component;

@Component
public class EmissorToken {

    public static final String EMISSOR = "ponto-eletronico";

    public record TokenEmitido(String token, Instant expiraEm) {
    }

    private final JwtEncoder encoder;
    private final PontoProperties.Jwt config;
    private final Clock relogio;

    public EmissorToken(JwtEncoder encoder, PontoProperties propriedades, Clock relogio) {
        this.encoder = encoder;
        this.config = propriedades.jwt();
        this.relogio = relogio;
    }

    public TokenEmitido paraPainel(Usuario usuario, UUID colaboradorId) {
        return emitir(usuario, colaboradorId, null, config.validadePainel());
    }

    public TokenEmitido paraDispositivo(Usuario usuario, UUID colaboradorId, UUID dispositivoId) {
        return emitir(usuario, colaboradorId, dispositivoId, config.validadeDispositivo());
    }

    private TokenEmitido emitir(Usuario usuario, UUID colaboradorId, UUID dispositivoId, Duration validade) {
        Instant agora = relogio.instant();
        Instant expira = agora.plus(validade);
        JwtClaimsSet.Builder claims = JwtClaimsSet.builder()
                .issuer(EMISSOR)
                .subject(usuario.getId().toString())
                .issuedAt(agora)
                .expiresAt(expira)
                .id(UUID.randomUUID().toString())
                .claim(UsuarioAutenticado.CLAIM_EMPRESA, usuario.getEmpresaId().toString())
                .claim(UsuarioAutenticado.CLAIM_PERFIL, usuario.getPerfil().name());
        if (colaboradorId != null) {
            claims.claim(UsuarioAutenticado.CLAIM_COLABORADOR, colaboradorId.toString());
        }
        if (dispositivoId != null) {
            claims.claim(UsuarioAutenticado.CLAIM_DISPOSITIVO, dispositivoId.toString());
        }
        JwsHeader cabecalho = JwsHeader.with(MacAlgorithm.HS256).build();
        String token = encoder.encode(JwtEncoderParameters.from(cabecalho, claims.build())).getTokenValue();
        return new TokenEmitido(token, expira);
    }
}
