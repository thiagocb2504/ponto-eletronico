package br.com.pontoeletronico.config;

import br.com.pontoeletronico.auditoria.InterceptadorAuditoria;
import br.com.pontoeletronico.seguranca.UsuarioAutenticadoResolver;
import java.util.List;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final InterceptadorAuditoria auditoria;

    public WebConfig(InterceptadorAuditoria auditoria) {
        this.auditoria = auditoria;
    }

    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(new UsuarioAutenticadoResolver());
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(auditoria).addPathPatterns("/api/**");
    }
}
