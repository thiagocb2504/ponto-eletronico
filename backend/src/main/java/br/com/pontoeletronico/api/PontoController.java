package br.com.pontoeletronico.api;

import br.com.pontoeletronico.api.Visoes.AjusteVisao;
import br.com.pontoeletronico.api.Visoes.RegistroVisao;
import br.com.pontoeletronico.jornada.ResumoPeriodo;
import br.com.pontoeletronico.jornada.TipoRegistro;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import br.com.pontoeletronico.servico.DispositivoService;
import br.com.pontoeletronico.servico.FacialService;
import br.com.pontoeletronico.servico.AjusteService;
import br.com.pontoeletronico.servico.JornadaService;
import br.com.pontoeletronico.servico.PontoService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Endpoints do próprio colaborador: só enxerga os próprios dados. */
@RestController
public class PontoController {

    public record NovoRegistro(@NotNull UUID id, @NotNull TipoRegistro tipo, @NotNull Instant momento) {
    }

    public record Lote(@NotEmpty @Size(max = PontoService.TAMANHO_MAXIMO_LOTE) List<@Valid @NotNull NovoRegistro> registros) {
    }

    public record PedidoInclusao(@NotNull TipoRegistro tipo, @NotNull Instant momento,
                                 @NotBlank @Size(max = 500) String justificativa) {
    }

    public record PedidoDesconsideracao(@NotNull UUID registroId, @NotBlank @Size(max = 500) String justificativa) {
    }

    public record Heartbeat(Instant recebidoEm) {
    }

    public record CadastroFacial(@NotNull @Size(min = 3, max = 10) List<@NotNull @Size(min = 128, max = 128) List<@NotNull Double>> amostras,
                                 boolean consentimento) {
    }

    private final PontoService ponto;
    private final JornadaService jornada;
    private final AjusteService ajustes;
    private final DispositivoService dispositivo;
    private final FacialService facial;

    public PontoController(PontoService ponto, JornadaService jornada, AjusteService ajustes,
                           DispositivoService dispositivo, FacialService facial) {
        this.facial = facial;
        this.ponto = ponto;
        this.jornada = jornada;
        this.ajustes = ajustes;
        this.dispositivo = dispositivo;
    }

    /** RF02 + RF16: um ou vários registros (a fila offline manda em lote). Idempotente pelo id. */
    @PostMapping("/api/ponto/registros")
    public List<PontoService.Resultado> registrar(UsuarioAutenticado eu, @Valid @RequestBody Lote lote) {
        return ponto.registrar(eu, lote.registros().stream()
                .map(r -> new PontoService.NovoRegistro(r.id(), r.tipo(), r.momento()))
                .toList());
    }

    @GetMapping("/api/ponto/registros")
    public List<RegistroVisao> meusRegistros(UsuarioAutenticado eu,
                                             @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                             @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return RegistroVisao.de(ponto.listar(eu.empresaId(), eu.exigirColaborador(), de, ate));
    }

    /** RF04: saldo de horas e espelho do período. */
    @GetMapping("/api/ponto/jornada")
    public ResumoPeriodo minhaJornada(UsuarioAutenticado eu,
                                      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return jornada.resumo(eu.empresaId(), eu.exigirColaborador(), de, ate);
    }

    /** RF06: pedir inclusão de marcação esquecida. */
    @PostMapping("/api/ponto/ajustes/inclusao")
    @ResponseStatus(HttpStatus.CREATED)
    public AjusteVisao pedirInclusao(UsuarioAutenticado eu, @Valid @RequestBody PedidoInclusao pedido) {
        return AjusteVisao.de(ajustes.solicitarInclusao(eu, pedido.tipo(), pedido.momento(), pedido.justificativa()));
    }

    /** RF06: pedir que uma marcação errada seja desconsiderada. */
    @PostMapping("/api/ponto/ajustes/desconsideracao")
    @ResponseStatus(HttpStatus.CREATED)
    public AjusteVisao pedirDesconsideracao(UsuarioAutenticado eu, @Valid @RequestBody PedidoDesconsideracao pedido) {
        return AjusteVisao.de(ajustes.solicitarDesconsideracao(eu, pedido.registroId(), pedido.justificativa()));
    }

    @GetMapping("/api/ponto/ajustes")
    public List<AjusteVisao> meusAjustes(UsuarioAutenticado eu) {
        return ajustes.doColaborador(eu).stream().map(AjusteVisao::de).toList();
    }

    /** Meu rosto: situação do cadastro facial de quem está logado. */
    @GetMapping("/api/ponto/facial")
    public FacialService.Situacao meuFacial(UsuarioAutenticado eu) {
        return facial.situacao(eu.empresaId(), eu.exigirColaborador());
    }

    /** Cadastra (ou refaz) o rosto. Só no computador autorizado e com o termo aceito. */
    @PutMapping("/api/ponto/facial")
    public FacialService.Situacao cadastrarFacial(UsuarioAutenticado eu, @Valid @RequestBody CadastroFacial corpo) {
        return facial.cadastrar(eu, corpo.amostras(), corpo.consentimento());
    }

    /** LGPD: o titular apaga o próprio cadastro facial quando quiser. */
    @DeleteMapping("/api/ponto/facial")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void apagarFacial(UsuarioAutenticado eu) {
        facial.apagar(eu.empresaId(), eu.exigirColaborador());
    }

    @PostMapping("/api/dispositivo/heartbeat")
    public Heartbeat heartbeat(UsuarioAutenticado eu) {
        return new Heartbeat(dispositivo.heartbeat(eu));
    }
}
