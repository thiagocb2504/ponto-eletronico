package br.com.pontoeletronico.seguranca;

import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Confere no banco, a cada chamada, se a conta do JWT continua ativa: o desligamento encerra na hora as sessões já
 * abertas (ADR 0025). A única rota que passa é o envio de marcações, porque a fila do navegador pode ter ponto batido
 * antes do desligamento; {@code PontoService} recusa as marcações posteriores.
 */
public class FiltroAcessoAtivo extends OncePerRequestFilter {

    private static final String ENVIO_DE_MARCACOES = "/api/ponto/registros";

    private final UsuarioRepository usuarios;
    private final ObjectMapper json;

    public FiltroAcessoAtivo(UsuarioRepository usuarios, ObjectMapper json) {
        this.usuarios = usuarios;
        this.json = json;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest pedido, HttpServletResponse resposta, FilterChain cadeia)
            throws ServletException, IOException {
        if (SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken token) {
            Optional<Usuario> usuario = usuarios.findById(UUID.fromString(token.getToken().getSubject()));
            if (!usuario.map(Usuario::isAtivo).orElse(false) && !(enviaMarcacoes(pedido)
                    && usuario.map(Usuario::getDesativadoEm).isPresent())) {
                recusar(resposta);
                return;
            }
        }
        cadeia.doFilter(pedido, resposta);
    }

    private static boolean enviaMarcacoes(HttpServletRequest pedido) {
        return "POST".equals(pedido.getMethod()) && ENVIO_DE_MARCACOES.equals(pedido.getRequestURI());
    }

    private void recusar(HttpServletResponse resposta) throws IOException {
        SecurityContextHolder.clearContext();
        ProblemDetail problema = ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED,
                "Seu acesso foi encerrado. Fale com o RH.");
        resposta.setStatus(HttpStatus.UNAUTHORIZED.value());
        resposta.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer error=\"invalid_token\"");
        resposta.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        resposta.setCharacterEncoding("UTF-8");
        json.writeValue(resposta.getWriter(), problema);
    }
}
