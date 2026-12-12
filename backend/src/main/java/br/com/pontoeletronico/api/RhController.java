package br.com.pontoeletronico.api;

import br.com.pontoeletronico.api.Visoes.AjusteVisao;
import br.com.pontoeletronico.api.Visoes.ColaboradorVisao;
import br.com.pontoeletronico.api.Visoes.DispositivoVisao;
import br.com.pontoeletronico.api.Visoes.RegistroVisao;
import br.com.pontoeletronico.auditoria.LogAuditoriaRepository;
import br.com.pontoeletronico.dominio.Ajuste;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.ColaboradorRepository;
import br.com.pontoeletronico.dominio.DispositivoRepository;
import br.com.pontoeletronico.dominio.Perfil;
import br.com.pontoeletronico.dominio.RegistroPonto;
import br.com.pontoeletronico.dominio.RegistroPontoRepository;
import br.com.pontoeletronico.dominio.SistemaOperacional;
import br.com.pontoeletronico.dominio.TipoCredencial;
import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import br.com.pontoeletronico.jornada.ResumoPeriodo;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import br.com.pontoeletronico.servico.AjusteService;
import br.com.pontoeletronico.servico.CadastroService;
import br.com.pontoeletronico.servico.JornadaService;
import br.com.pontoeletronico.servico.PontoService;
import br.com.pontoeletronico.servico.StatusService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Painel do RH. Todas as consultas são filtradas pela empresa do RH logado. */
@RestController
@RequestMapping("/api/rh")
public class RhController {

    public record NovoColaborador(@NotBlank @Size(max = 200) String nome,
                                  @NotBlank @Email @Size(max = 254) String email,
                                  @Size(max = 200) String senha,
                                  Perfil perfil,
                                  @NotBlank @Size(max = 30) String matricula,
                                  @Size(max = 120) String cargo,
                                  @NotNull LocalDate dataAdmissao,
                                  LocalTime entradaPrevista,
                                  @Size(max = 14) String cpf,
                                  br.com.pontoeletronico.jornada.Escala escala,
                                  LocalDate inicioCiclo) {
    }

    public record NovaCredencial(@NotNull TipoCredencial tipo, @NotBlank @Size(max = 30) String valor) {
    }

    public record NovoDispositivo(@NotNull UUID colaboradorId, @NotNull SistemaOperacional sistema,
                                  @NotBlank @Size(max = 100) String serial) {
    }

    public record DispositivoCriado(DispositivoVisao dispositivo, String tokenDispositivo) {
    }

    public record Desligamento(@NotNull LocalDate data) {
    }

    public record Decisao(@NotNull Boolean aprovado, @Size(max = 500) String motivo) {
    }

    public record NovoFeriado(@NotNull LocalDate data, @NotBlank @Size(max = 120) String nome,
                              @NotNull br.com.pontoeletronico.dominio.FeriadoRepository.Abrangencia abrangencia) {
    }

    /** colaboradores vazio = fechar todos os que estão prontos. */
    public record PedidoFechamento(@NotNull java.time.YearMonth competencia, List<UUID> colaboradores) {
    }

    public record Reabertura(@NotBlank @Size(max = 500) String motivo) {
    }

    public record NovoPerfil(@NotNull Perfil perfil) {
    }

    public record NovoGestor(UUID gestorId) {
    }

    /** Linha do painel de fechamento, com o fechamento em formato de visão. */
    public record LinhaFechamento(UUID colaboradorId, String nome, String matricula, Visoes.FechamentoVisao fechamento,
                                  long trabalhadoMin, long previstoMin, long saldoPeriodoMin, long saldoAnteriorMin,
                                  long saldoFinalMin, int faltas, int atrasos,
                                  List<br.com.pontoeletronico.jornada.FechamentoPeriodo.Pendencia> pendencias) {
        static LinhaFechamento de(br.com.pontoeletronico.servico.FechamentoService.Linha l) {
            return new LinhaFechamento(l.colaboradorId(), l.nome(), l.matricula(),
                    Visoes.FechamentoVisao.de(l.fechamento()), l.trabalhadoMin(), l.previstoMin(), l.saldoPeriodoMin(),
                    l.saldoAnteriorMin(), l.saldoFinalMin(), l.faltas(), l.atrasos(), l.pendencias());
        }
    }

    private final CadastroService cadastro;
    private final ColaboradorRepository colaboradores;
    private final UsuarioRepository usuarios;
    private final DispositivoRepository dispositivos;
    private final PontoService ponto;
    private final JornadaService jornada;
    private final AjusteService ajustes;
    private final StatusService status;
    private final LogAuditoriaRepository auditoria;
    private final RegistroPontoRepository registrosPonto;
    private final br.com.pontoeletronico.dominio.CredencialRepository credenciais;
    private final br.com.pontoeletronico.servico.FacialService facial;
    private br.com.pontoeletronico.servico.CalendarioService calendario;
    private br.com.pontoeletronico.servico.FechamentoService fechamentos;
    private br.com.pontoeletronico.servico.FolhaService folha;

    @org.springframework.beans.factory.annotation.Autowired
    void fase7(br.com.pontoeletronico.servico.CalendarioService calendario,
               br.com.pontoeletronico.servico.FechamentoService fechamentos,
               br.com.pontoeletronico.servico.FolhaService folha) {
        this.calendario = calendario;
        this.fechamentos = fechamentos;
        this.folha = folha;
    }

    public RhController(CadastroService cadastro, ColaboradorRepository colaboradores, UsuarioRepository usuarios,
                        DispositivoRepository dispositivos, PontoService ponto, JornadaService jornada,
                        AjusteService ajustes, StatusService status, LogAuditoriaRepository auditoria,
                        RegistroPontoRepository registrosPonto, br.com.pontoeletronico.dominio.CredencialRepository credenciais,
                        br.com.pontoeletronico.servico.FacialService facial) {
        this.credenciais = credenciais;
        this.facial = facial;
        this.cadastro = cadastro;
        this.colaboradores = colaboradores;
        this.usuarios = usuarios;
        this.dispositivos = dispositivos;
        this.ponto = ponto;
        this.jornada = jornada;
        this.ajustes = ajustes;
        this.status = status;
        this.auditoria = auditoria;
        this.registrosPonto = registrosPonto;
    }

    // ---- Cadastro (RF08) ----

    @GetMapping("/colaboradores")
    public List<ColaboradorVisao> colaboradores(UsuarioAutenticado eu) {
        Map<UUID, Usuario> porId = usuarios.findByEmpresaId(eu.empresaId()).stream()
                .collect(Collectors.toMap(Usuario::getId, Function.identity()));
        java.util.Set<UUID> comFacial = credenciais.comFacialAtivo(eu.empresaId());
        return colaboradores.findByEmpresaIdOrderByMatricula(eu.empresaId()).stream()
                .map(c -> ColaboradorVisao.de(c, porId.get(c.getUsuarioId()), comFacial.contains(c.getId())))
                .toList();
    }

    @PostMapping("/colaboradores")
    @ResponseStatus(HttpStatus.CREATED)
    public ColaboradorVisao criarColaborador(UsuarioAutenticado eu, @Valid @RequestBody NovoColaborador corpo) {
        CadastroService.ColaboradorCriado criado = cadastro.criarColaborador(eu.empresaId(),
                new CadastroService.NovoColaborador(corpo.nome(), corpo.email(), corpo.senha(), corpo.perfil(),
                        corpo.matricula(), corpo.cargo(), corpo.dataAdmissao(), corpo.entradaPrevista(), corpo.cpf(),
                        corpo.escala(), corpo.inicioCiclo()));
        return ColaboradorVisao.de(criado.colaborador(), criado.usuario(), false);
    }

    @PutMapping("/colaboradores/{id}/credenciais")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void definirCredencial(UsuarioAutenticado eu, @PathVariable UUID id,
                                  @Valid @RequestBody NovaCredencial corpo) {
        cadastro.definirCredencial(eu.empresaId(), id, corpo.tipo(), corpo.valor());
    }

    /** LGPD: o RH também pode eliminar o cadastro facial (ex.: a pedido do titular). */
    @DeleteMapping("/colaboradores/{id}/facial")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void apagarFacial(UsuarioAutenticado eu, @PathVariable UUID id) {
        facial.apagar(eu.empresaId(), id);
    }

    @PostMapping("/colaboradores/{id}/desligamento")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void desligar(UsuarioAutenticado eu, @PathVariable UUID id, @Valid @RequestBody Desligamento corpo) {
        cadastro.desligar(eu.empresaId(), id, corpo.data());
    }

    @GetMapping("/dispositivos")
    public List<DispositivoVisao> dispositivos(UsuarioAutenticado eu) {
        return dispositivos.findByEmpresaId(eu.empresaId()).stream().map(DispositivoVisao::de).toList();
    }

    /** O token de dispositivo só aparece nesta resposta. */
    @PostMapping("/dispositivos")
    @ResponseStatus(HttpStatus.CREATED)
    public DispositivoCriado registrarDispositivo(UsuarioAutenticado eu, @Valid @RequestBody NovoDispositivo corpo) {
        CadastroService.DispositivoRegistrado r = cadastro.registrarDispositivo(eu.empresaId(), corpo.colaboradorId(),
                corpo.sistema(), corpo.serial());
        return new DispositivoCriado(DispositivoVisao.de(r.dispositivo()), r.tokenDispositivo());
    }

    // ---- Acompanhamento (RF07, RF09) ----

    @GetMapping("/status")
    public List<StatusService.StatusColaborador> status(UsuarioAutenticado eu) {
        return status.status(eu.empresaId());
    }

    @GetMapping("/colaboradores/{id}/registros")
    public List<RegistroVisao> registros(UsuarioAutenticado eu, @PathVariable UUID id,
                                         @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                         @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        Colaborador c = cadastro.buscarColaborador(eu.empresaId(), id);
        return RegistroVisao.de(ponto.listar(eu.empresaId(), c.getId(), de, ate));
    }

    @GetMapping("/colaboradores/{id}/jornada")
    public ResumoPeriodo jornada(UsuarioAutenticado eu, @PathVariable UUID id,
                                 @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                 @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return jornada.resumo(eu.empresaId(), id, de, ate);
    }

    // ---- Ajustes (RF12) ----

    @GetMapping("/ajustes")
    public List<AjusteVisao> ajustes(UsuarioAutenticado eu,
                                     @RequestParam(defaultValue = "PENDENTE") Ajuste.Status status) {
        return comRegistros(ajustes.porStatus(eu.empresaId(), status));
    }

    @PostMapping("/ajustes/{id}/decisao")
    public AjusteVisao decidir(UsuarioAutenticado eu, @PathVariable UUID id, @Valid @RequestBody Decisao corpo) {
        return comRegistros(List.of(ajustes.decidir(eu, id, corpo.aprovado(), corpo.motivo()))).get(0);
    }

    private List<AjusteVisao> comRegistros(List<Ajuste> lista) {
        List<UUID> ids = lista.stream().map(Ajuste::getRegistroId).filter(java.util.Objects::nonNull).toList();
        Map<UUID, RegistroPonto> porId = registrosPonto.findAllById(ids).stream()
                .collect(Collectors.toMap(RegistroPonto::getId, Function.identity()));
        return lista.stream().map(a -> AjusteVisao.de(a, porId.get(a.getRegistroId()))).toList();
    }

    // ---- Acesso e equipe ----

    /** Código de primeiro acesso: aparece só nesta resposta. */
    @PostMapping("/colaboradores/{id}/codigo-acesso")
    @ResponseStatus(HttpStatus.CREATED)
    public br.com.pontoeletronico.servico.CadastroService.CodigoGerado codigoAcesso(UsuarioAutenticado eu,
                                                                                @PathVariable UUID id) {
        return cadastro.gerarCodigoAcesso(eu.empresaId(), id, eu.usuarioId());
    }

    @PutMapping("/colaboradores/{id}/perfil")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void definirPerfil(UsuarioAutenticado eu, @PathVariable UUID id, @Valid @RequestBody NovoPerfil corpo) {
        cadastro.definirPerfil(eu.empresaId(), id, corpo.perfil(), eu.usuarioId());
    }

    @PutMapping("/colaboradores/{id}/gestor")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void definirGestor(UsuarioAutenticado eu, @PathVariable UUID id, @RequestBody NovoGestor corpo) {
        cadastro.definirGestor(eu.empresaId(), id, corpo == null ? null : corpo.gestorId());
    }

    // ---- Calendário da empresa ----

    @PostMapping("/feriados")
    @ResponseStatus(HttpStatus.CREATED)
    public br.com.pontoeletronico.servico.CalendarioService.FeriadoVisao novoFeriado(UsuarioAutenticado eu,
                                                                                 @Valid @RequestBody NovoFeriado corpo) {
        return calendario.adicionar(eu.empresaId(), corpo.data(), corpo.nome(), corpo.abrangencia());
    }

    @DeleteMapping("/feriados/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removerFeriado(UsuarioAutenticado eu, @PathVariable UUID id) {
        calendario.remover(eu.empresaId(), id);
    }

    // ---- Fechamento do mês e folha ----

    @GetMapping("/fechamentos")
    public List<LinhaFechamento> fechamentos(UsuarioAutenticado eu, @RequestParam java.time.YearMonth competencia) {
        return fechamentos.painel(eu, competencia).stream().map(LinhaFechamento::de).toList();
    }

    @PostMapping("/fechamentos")
    public List<br.com.pontoeletronico.servico.FechamentoService.Resultado> fechar(
            UsuarioAutenticado eu, @Valid @RequestBody PedidoFechamento corpo) {
        if (!corpo.competencia().isBefore(java.time.YearMonth.from(java.time.LocalDate.now(ponto.zonaDa(eu.empresaId()))))) {
            throw ErroApi.invalido("Só é possível fechar meses que já terminaram");
        }
        return fechamentos.fechar(eu, corpo.competencia(), corpo.colaboradores());
    }

    @PostMapping("/fechamentos/{id}/reabertura")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reabrir(UsuarioAutenticado eu, @PathVariable UUID id, @Valid @RequestBody Reabertura corpo) {
        fechamentos.reabrir(eu, id, corpo.motivo());
    }

    /** CSV para a folha de pagamento (Excel em português: separador ";" e BOM UTF-8). */
    @GetMapping(value = "/folha", produces = "text/csv")
    public org.springframework.http.ResponseEntity<byte[]> folha(UsuarioAutenticado eu,
                                                               @RequestParam java.time.YearMonth competencia) {
        byte[] corpo = folha.csv(eu, competencia).getBytes(java.nio.charset.StandardCharsets.UTF_8);
        return org.springframework.http.ResponseEntity.ok()
                .header(org.springframework.http.HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"folha-" + competencia + ".csv\"")
                .contentType(org.springframework.http.MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(corpo);
    }

    // ---- Auditoria (RF13) ----

    @GetMapping("/auditoria")
    public List<LogAuditoriaRepository.Entrada> auditoria(
            UsuarioAutenticado eu,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate,
            @RequestParam(defaultValue = "500") @Min(1) @Max(5000) int limite) {
        ZoneId zona = ponto.zonaDa(eu.empresaId());
        Instant inicio = de.atStartOfDay(zona).toInstant();
        Instant fim = ate.plusDays(1).atStartOfDay(zona).toInstant();
        return auditoria.listar(eu.empresaId(), inicio, fim, Math.min(limite, 5000));
    }
}
