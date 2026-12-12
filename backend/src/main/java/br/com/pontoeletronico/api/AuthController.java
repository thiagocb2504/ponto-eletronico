package br.com.pontoeletronico.api;

import br.com.pontoeletronico.auditoria.InterceptadorAuditoria;
import br.com.pontoeletronico.dominio.TipoCredencial;
import br.com.pontoeletronico.servico.AutenticacaoService;
import br.com.pontoeletronico.servico.AutenticacaoService.Sessao;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** RF01: login por e-mail e senha, ou por PIN, CPF ou RG num navegador autorizado pelo RH. */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    /** serial e tokenDispositivo são opcionais: o navegador autorizado os envia para poder registrar ponto. */
    public record LoginPainel(@NotBlank @Size(max = 254) String email, @NotBlank @Size(max = 200) String senha,
                              @Size(max = 100) String serial, @Size(max = 100) String tokenDispositivo) {
    }

    public record LoginDispositivo(@NotBlank @Size(max = 100) String serial,
                              @NotBlank @Size(max = 100) String tokenDispositivo,
                              @NotNull TipoCredencial tipo,
                              @NotBlank @Size(max = 30) String valor) {
    }

    public record LoginFacial(@NotBlank @Size(max = 100) String serial,
                              @NotBlank @Size(max = 100) String tokenDispositivo,
                              @NotNull @Size(min = 128, max = 128) java.util.List<@NotNull Double> descritor) {
    }

    public record PrimeiroAcesso(@NotBlank @Size(max = 100) String serial,
                                 @NotBlank @Size(max = 100) String tokenDispositivo,
                                 @NotBlank @Size(max = 20) String codigo,
                                 @NotBlank @Size(max = 8) String novoPin) {
    }

    private final AutenticacaoService autenticacao;

    public AuthController(AutenticacaoService autenticacao) {
        this.autenticacao = autenticacao;
    }

    @PostMapping("/login")
    public Sessao login(@Valid @RequestBody LoginPainel corpo, HttpServletRequest request) {
        return auditado(autenticacao.loginPainel(corpo.email(), corpo.senha(), corpo.serial(),
                corpo.tokenDispositivo()), request);
    }

    @PostMapping("/dispositivo")
    public Sessao loginDispositivo(@Valid @RequestBody LoginDispositivo corpo, HttpServletRequest request) {
        return auditado(autenticacao.loginDispositivo(corpo.serial(), corpo.tokenDispositivo(), corpo.tipo(),
                corpo.valor()), request);
    }

    /** Só o vetor de 128 números calculado no navegador; nenhuma imagem trafega. */
    @PostMapping("/facial")
    public Sessao loginFacial(@Valid @RequestBody LoginFacial corpo, HttpServletRequest request) {
        return auditado(autenticacao.loginFacial(corpo.serial(), corpo.tokenDispositivo(), corpo.descritor()), request);
    }

    /** Cria o próprio PIN com o código de uso único que o RH entregou, no computador autorizado. */
    @PostMapping("/primeiro-acesso")
    public Sessao primeiroAcesso(@Valid @RequestBody PrimeiroAcesso corpo, HttpServletRequest request) {
        return auditado(autenticacao.primeiroAcesso(corpo.serial(), corpo.tokenDispositivo(), corpo.codigo(),
                corpo.novoPin()), request);
    }

    private static Sessao auditado(Sessao sessao, HttpServletRequest request) {
        request.setAttribute(InterceptadorAuditoria.ATRIBUTO_USUARIO, sessao.usuarioId());
        request.setAttribute(InterceptadorAuditoria.ATRIBUTO_EMPRESA, sessao.empresaId());
        return sessao;
    }
}
