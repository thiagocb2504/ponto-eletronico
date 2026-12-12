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

    /** Localização lida pelo navegador do celular só no momento da marcação (ADR 0020). */
    public record Localizacao(@NotNull @jakarta.validation.constraints.DecimalMin("-90") @jakarta.validation.constraints.DecimalMax("90") Double latitude,
                              @NotNull @jakarta.validation.constraints.DecimalMin("-180") @jakarta.validation.constraints.DecimalMax("180") Double longitude,
                              @jakarta.validation.constraints.PositiveOrZero Double precisao) {
    }

    /** @param offline true se o navegador guardou a marcação na fila por falta de rede */
    public record NovoRegistro(@NotNull UUID id, @NotNull TipoRegistro tipo, @NotNull Instant momento,
                               Boolean offline, @Valid Localizacao localizacao) {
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

    /** minutos só para abono de algumas horas num único dia. */
    public record PedidoAusencia(@NotNull br.com.pontoeletronico.dominio.AusenciaRepository.Tipo tipo,
                                 @NotNull LocalDate inicio, @NotNull LocalDate fim,
                                 @jakarta.validation.constraints.Min(1) @jakarta.validation.constraints.Max(720) Integer minutos,
                                 @NotBlank @Size(max = 500) String motivo) {
        public br.com.pontoeletronico.servico.AusenciaService.Pedido paraServico() {
            return new br.com.pontoeletronico.servico.AusenciaService.Pedido(tipo, inicio, fim, minutos, motivo);
        }
    }

    public record Resposta(@NotNull Boolean deAcordo, @Size(max = 500) String contestacao) {
    }

    public record TrocaPin(@Size(max = 8) String pinAtual, @NotBlank @Size(max = 8) String novoPin) {
    }

    /**
     * @param entradaPrevista usada nos lembretes ("você ainda não registrou a entrada")
     * @param cargaDiariaMinutos jornada do dia na escala vigente (anel e previsão de saída)
     * @param pontoCelular    o RH liberou o ponto pelo celular (com a área {@code areaNome})
     */
    public record MeuAcesso(boolean temPin, long bancoDeHorasMin, java.time.LocalTime entradaPrevista,
                            br.com.pontoeletronico.jornada.Escala escala, String escalaDescricao,
                            int cargaDiariaMinutos, boolean noturna, boolean pontoCelular, String areaNome,
                            Integer areaRaioM) {
    }

    private final PontoService ponto;
    private final JornadaService jornada;
    private br.com.pontoeletronico.servico.AusenciaService ausencias;
    private br.com.pontoeletronico.servico.FechamentoService fechamentos;
    private br.com.pontoeletronico.servico.ComprovanteService comprovantes;
    private br.com.pontoeletronico.servico.CadastroService cadastro;
    private br.com.pontoeletronico.servico.CalendarioService calendario;
    private br.com.pontoeletronico.seguranca.LimitadorTentativas limitador;

    @org.springframework.beans.factory.annotation.Autowired
    void fase7(br.com.pontoeletronico.servico.AusenciaService ausencias,
               br.com.pontoeletronico.servico.FechamentoService fechamentos,
               br.com.pontoeletronico.servico.ComprovanteService comprovantes,
               br.com.pontoeletronico.servico.CadastroService cadastro,
               br.com.pontoeletronico.servico.CalendarioService calendario,
               br.com.pontoeletronico.seguranca.LimitadorTentativas limitador) {
        this.ausencias = ausencias;
        this.fechamentos = fechamentos;
        this.comprovantes = comprovantes;
        this.cadastro = cadastro;
        this.calendario = calendario;
        this.limitador = limitador;
    }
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
                .map(r -> new PontoService.NovoRegistro(r.id(), r.tipo(), r.momento(), r.offline(),
                        r.localizacao() == null ? null : new PontoService.Local(r.localizacao().latitude(),
                                r.localizacao().longitude(), r.localizacao().precisao())))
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

    // ---- Férias, atestados e abonos ----

    @GetMapping("/api/ponto/ausencias")
    public List<Visoes.AusenciaVisao> minhasAusencias(UsuarioAutenticado eu) {
        return ausencias.minhas(eu).stream().map(Visoes.AusenciaVisao::de).toList();
    }

    @PostMapping("/api/ponto/ausencias")
    @ResponseStatus(HttpStatus.CREATED)
    public Visoes.AusenciaVisao pedirAusencia(UsuarioAutenticado eu, @Valid @RequestBody PedidoAusencia pedido) {
        return Visoes.AusenciaVisao.de(ausencias.solicitar(eu, pedido.paraServico()));
    }

    @PostMapping("/api/ponto/ausencias/{id}/cancelamento")
    public Visoes.AusenciaVisao cancelarAusencia(UsuarioAutenticado eu, @org.springframework.web.bind.annotation.PathVariable UUID id) {
        return Visoes.AusenciaVisao.de(ausencias.cancelar(eu, id));
    }

    // ---- Fechamento do mês: "de acordo" do colaborador ----

    @GetMapping("/api/ponto/fechamentos")
    public List<Visoes.FechamentoVisao> meusFechamentos(UsuarioAutenticado eu) {
        return fechamentos.doColaborador(eu, eu.exigirColaborador()).stream().map(Visoes.FechamentoVisao::de).toList();
    }

    @PostMapping("/api/ponto/fechamentos/{id}/resposta")
    public Visoes.FechamentoVisao responderFechamento(UsuarioAutenticado eu,
                                                      @org.springframework.web.bind.annotation.PathVariable UUID id,
                                                      @Valid @RequestBody Resposta corpo) {
        return Visoes.FechamentoVisao.de(fechamentos.responder(eu, id, corpo.deAcordo(), corpo.contestacao()));
    }

    // ---- Comprovante de marcação (Portaria 671/2021) ----

    @GetMapping("/api/ponto/comprovantes/{registroId}")
    public br.com.pontoeletronico.servico.ComprovanteService.Comprovante comprovante(
            UsuarioAutenticado eu, @org.springframework.web.bind.annotation.PathVariable UUID registroId) {
        return comprovantes.meu(eu, registroId);
    }

    /** O mesmo comprovante em PDF assinado (PAdES), para o trabalhador guardar (art. 80). */
    @GetMapping("/api/ponto/comprovantes/{registroId}/pdf")
    public org.springframework.http.ResponseEntity<byte[]> comprovantePdf(
            UsuarioAutenticado eu, @org.springframework.web.bind.annotation.PathVariable UUID registroId) {
        return Visoes.pdf(comprovantes.pdf(comprovantes.meu(eu, registroId)));
    }

    // ---- Meu acesso: PIN criado pelo próprio colaborador ----

    @GetMapping("/api/ponto/acesso")
    public MeuAcesso meuAcesso(UsuarioAutenticado eu) {
        UUID colaboradorId = eu.exigirColaborador();
        br.com.pontoeletronico.dominio.Colaborador c = cadastro.buscarColaborador(eu.empresaId(), colaboradorId);
        return new MeuAcesso(cadastro.temPin(colaboradorId), fechamentos.bancoDeHoras(colaboradorId),
                c.getEntradaPrevista() != null ? c.getEntradaPrevista() : c.getEscala().entradaPadrao(),
                c.getEscala(), c.getEscala().descricao(), c.getEscala().cargaDiariaMinutos(), c.getEscala().noturna(),
                c.isPontoCelular(), c.getAreaNome(), c.getAreaRaioM());
    }

    @PutMapping("/api/ponto/pin")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void trocarPin(UsuarioAutenticado eu, @Valid @RequestBody TrocaPin corpo) {
        String chave = "pin:" + eu.usuarioId();
        limitador.verificar(chave);
        try {
            cadastro.trocarMeuPin(eu.empresaId(), eu.exigirColaborador(), corpo.pinAtual(), corpo.novoPin());
            limitador.registrarSucesso(chave);
        } catch (ErroApi e) {
            if (e.status() == HttpStatus.FORBIDDEN) {
                limitador.registrarFalha(chave);
            }
            throw e;
        }
    }

    // ---- Calendário (leitura para todos; o RH edita em /api/rh/feriados) ----

    @GetMapping("/api/ponto/calendario")
    public br.com.pontoeletronico.servico.CalendarioService.Ano calendario(UsuarioAutenticado eu, @RequestParam int ano) {
        return calendario.ano(eu.empresaId(), ano);
    }

    @PostMapping("/api/dispositivo/heartbeat")
    public Heartbeat heartbeat(UsuarioAutenticado eu) {
        return new Heartbeat(dispositivo.heartbeat(eu));
    }
}
