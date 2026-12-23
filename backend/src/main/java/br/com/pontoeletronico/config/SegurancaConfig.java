package br.com.pontoeletronico.config;

import br.com.pontoeletronico.dominio.UsuarioRepository;
import br.com.pontoeletronico.seguranca.EmissorToken;
import br.com.pontoeletronico.seguranca.FiltroAcessoAtivo;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.List;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;

/**
 * API sem estado: JWT HS256 assinado pelo próprio backend (ADR 0003); a conta é conferida a cada chamada (ADR 0025).
 * Perfil RH acessa /api/rh/**; RH e GESTOR acessam /api/equipe/** (o serviço limita o gestor à própria equipe);
 * qualquer usuário autenticado acessa /api/ponto/** (o serviço exige
 * que a conta tenha registro de colaborador).
 */
@Configuration
public class SegurancaConfig {

    @Bean
    SecurityFilterChain filtros(HttpSecurity http, JwtAuthenticationConverter conversor, UsuarioRepository usuarios,
                               ObjectMapper json) throws Exception {
        http
                .csrf(csrf -> csrf.disable()) // sem cookies de sessão: o token vai no cabeçalho Authorization
                .cors(Customizer.withDefaults())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/auth/dispositivo", "/api/auth/facial",
                                "/api/auth/primeiro-acesso").permitAll()
                        .requestMatchers("/actuator/health/**").permitAll()
                        // Só na porta de gestão (8081), que não é publicada nem passa pelo Caddy.
                        .requestMatchers("/actuator/prometheus").permitAll()
                        .requestMatchers("/api/rh/**").hasRole("RH")
                        .requestMatchers("/api/equipe/**").hasAnyRole("RH", "GESTOR")
                        .requestMatchers("/api/ponto/**", "/api/dispositivo/**", "/api/conta/**").authenticated()
                        .anyRequest().denyAll())
                .oauth2ResourceServer(rs -> rs.jwt(jwt -> jwt.jwtAuthenticationConverter(conversor)))
                .addFilterAfter(new FiltroAcessoAtivo(usuarios, json), BearerTokenAuthenticationFilter.class);
        return http.build();
    }

    @Bean
    JwtAuthenticationConverter conversorJwt() {
        JwtAuthenticationConverter conversor = new JwtAuthenticationConverter();
        conversor.setJwtGrantedAuthoritiesConverter(jwt ->
                List.of(new SimpleGrantedAuthority("ROLE_" + jwt.getClaimAsString("perfil"))));
        return conversor;
    }

    @Bean
    SecretKey chaveJwt(PontoProperties propriedades) {
        byte[] bytes = propriedades.jwt().segredo().getBytes(StandardCharsets.UTF_8);
        return new SecretKeySpec(bytes, "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey chave) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(chave));
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKey chave) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(chave).macAlgorithm(MacAlgorithm.HS256).build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(EmissorToken.EMISSOR));
        return decoder;
    }

    /** Argon2id com os parâmetros recomendados pelo Spring Security 5.8+ (16 MiB, 2 iterações). */
    @Bean
    PasswordEncoder codificadorSenha() {
        return Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8();
    }

    @Bean
    Clock relogio() {
        return Clock.systemUTC();
    }
}
