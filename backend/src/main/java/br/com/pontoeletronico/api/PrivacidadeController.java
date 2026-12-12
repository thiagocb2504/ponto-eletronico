package br.com.pontoeletronico.api;

import br.com.pontoeletronico.dominio.TitularRepository;
import br.com.pontoeletronico.dominio.TitularRepository.Solicitacao;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import br.com.pontoeletronico.servico.PrivacidadeService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** LGPD (ADR 0021): qualquer pessoa logada (inclusive RH e gestor) cuida dos próprios dados; o RH responde os pedidos. */
@RestController
public class PrivacidadeController {

    public record Aceite(@NotBlank @Size(max = 20) String versao) {
    }

    public record NovoPedido(@NotNull TitularRepository.Tipo tipo, @NotBlank @Size(max = 1000) String descricao) {
    }

    public record Resposta(boolean atendida, @NotBlank @Size(max = 2000) String resposta) {
    }

    private final PrivacidadeService privacidade;
    private final ObjectMapper json;

    public PrivacidadeController(PrivacidadeService privacidade, ObjectMapper json) {
        this.privacidade = privacidade;
        this.json = json;
    }

    @GetMapping("/api/conta/termos")
    public PrivacidadeService.SituacaoTermos termos(UsuarioAutenticado eu) {
        return privacidade.termos(eu);
    }

    @PostMapping("/api/conta/termos")
    public PrivacidadeService.SituacaoTermos aceitar(UsuarioAutenticado eu, @Valid @RequestBody Aceite corpo) {
        return privacidade.aceitar(eu, corpo.versao());
    }

    @GetMapping("/api/conta/meus-dados")
    public ResponseEntity<byte[]> meusDados(UsuarioAutenticado eu) throws Exception {
        byte[] corpo = json.copy().enable(SerializationFeature.INDENT_OUTPUT)
                .writeValueAsBytes(privacidade.meusDados(eu));
        return Visoes.arquivo("meus-dados.json", "application/json", corpo, false);
    }

    @GetMapping("/api/conta/pedidos-lgpd")
    public List<Solicitacao> meusPedidos(UsuarioAutenticado eu) {
        return privacidade.minhas(eu);
    }

    @PostMapping("/api/conta/pedidos-lgpd")
    @ResponseStatus(HttpStatus.CREATED)
    public Solicitacao pedir(UsuarioAutenticado eu, @Valid @RequestBody NovoPedido corpo) {
        return privacidade.solicitar(eu, corpo.tipo(), corpo.descricao());
    }

    @GetMapping("/api/rh/pedidos-lgpd")
    public List<Solicitacao> pedidosDaEmpresa(UsuarioAutenticado eu) {
        return privacidade.daEmpresa(eu);
    }

    @PostMapping("/api/rh/pedidos-lgpd/{id}/resposta")
    public Solicitacao responder(UsuarioAutenticado eu, @PathVariable UUID id, @Valid @RequestBody Resposta corpo) {
        return privacidade.responder(eu, id, corpo.atendida(), corpo.resposta());
    }
}
