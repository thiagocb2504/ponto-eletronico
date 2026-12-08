package br.com.pontoeletronico.auditoria;

import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;

/**
 * Grava no log de auditoria toda chamada à API que chega a um controller (RF13).
 * Guarda só método, rota, status, usuário e IP: nunca corpo da requisição.
 */
@Component
public class InterceptadorAuditoria implements HandlerInterceptor {

    /** Os endpoints de login preenchem estes atributos, pois ali ainda não há JWT. */
    public static final String ATRIBUTO_USUARIO = "auditoria.usuarioId";
    public static final String ATRIBUTO_EMPRESA = "auditoria.empresaId";

    private static final Logger log = LoggerFactory.getLogger(InterceptadorAuditoria.class);

    private final LogAuditoriaRepository repositorio;

    public InterceptadorAuditoria(LogAuditoriaRepository repositorio) {
        this.repositorio = repositorio;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        try {
            UUID usuarioId = (UUID) request.getAttribute(ATRIBUTO_USUARIO);
            UUID empresaId = (UUID) request.getAttribute(ATRIBUTO_EMPRESA);
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth instanceof JwtAuthenticationToken token) {
                UsuarioAutenticado eu = UsuarioAutenticado.de(token.getToken());
                usuarioId = eu.usuarioId();
                empresaId = eu.empresaId();
            }
            Object padrao = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
            String acao = request.getMethod() + " " + (padrao != null ? padrao : request.getRequestURI());
            repositorio.registrar(empresaId, usuarioId, acao, request.getRequestURI(), response.getStatus(),
                    request.getRemoteAddr());
        } catch (RuntimeException e) {
            // Falha de auditoria não pode derrubar a resposta, mas precisa aparecer no log.
            log.error("Falha ao gravar log de auditoria", e);
        }
    }
}
