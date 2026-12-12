package br.com.pontoeletronico.api;

import br.com.pontoeletronico.api.Visoes.AjusteVisao;
import br.com.pontoeletronico.api.Visoes.AusenciaVisao;
import br.com.pontoeletronico.api.Visoes.ColaboradorVisao;
import br.com.pontoeletronico.api.Visoes.FechamentoVisao;
import br.com.pontoeletronico.api.Visoes.RegistroVisao;
import br.com.pontoeletronico.dominio.Ajuste;
import br.com.pontoeletronico.dominio.AusenciaRepository;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.CredencialRepository;
import br.com.pontoeletronico.dominio.RegistroPonto;
import br.com.pontoeletronico.dominio.RegistroPontoRepository;
import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import br.com.pontoeletronico.jornada.ResumoPeriodo;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import br.com.pontoeletronico.servico.AjusteService;
import br.com.pontoeletronico.servico.AusenciaService;
import br.com.pontoeletronico.servico.ComprovanteService;
import br.com.pontoeletronico.servico.EquipeService;
import br.com.pontoeletronico.servico.FechamentoService;
import br.com.pontoeletronico.servico.JornadaService;
import br.com.pontoeletronico.servico.PendenciaService;
import br.com.pontoeletronico.servico.PontoService;
import br.com.pontoeletronico.servico.StatusService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Acompanhamento de equipe para RH (empresa inteira) e GESTOR (só a própria equipe, ADR 0016):
 * status, espelho, ajustes, férias e ausências, fechamentos e lembretes de pendências.
 */
@RestController
@RequestMapping("/api/equipe")
public class EquipeController {

    private final EquipeService equipe;
    private final UsuarioRepository usuarios;
    private final CredencialRepository credenciais;
    private final StatusService status;
    private final PontoService ponto;
    private final JornadaService jornada;
    private final AjusteService ajustes;
    private final AusenciaService ausencias;
    private final FechamentoService fechamentos;
    private final PendenciaService pendencias;
    private final ComprovanteService comprovantes;
    private final RegistroPontoRepository registros;

    public EquipeController(EquipeService equipe, UsuarioRepository usuarios, CredencialRepository credenciais,
                            StatusService status, PontoService ponto, JornadaService jornada, AjusteService ajustes,
                            AusenciaService ausencias, FechamentoService fechamentos, PendenciaService pendencias,
                            ComprovanteService comprovantes, RegistroPontoRepository registros) {
        this.equipe = equipe;
        this.usuarios = usuarios;
        this.credenciais = credenciais;
        this.status = status;
        this.ponto = ponto;
        this.jornada = jornada;
        this.ajustes = ajustes;
        this.ausencias = ausencias;
        this.fechamentos = fechamentos;
        this.pendencias = pendencias;
        this.comprovantes = comprovantes;
        this.registros = registros;
    }

    @GetMapping("/colaboradores")
    public List<ColaboradorVisao> colaboradores(UsuarioAutenticado eu) {
        Map<UUID, Usuario> porId = usuarios.findByEmpresaId(eu.empresaId()).stream()
                .collect(Collectors.toMap(Usuario::getId, Function.identity()));
        Set<UUID> comFacial = credenciais.comFacialAtivo(eu.empresaId());
        return equipe.colaboradores(eu).stream()
                .map(c -> ColaboradorVisao.de(c, porId.get(c.getUsuarioId()), comFacial.contains(c.getId())))
                .toList();
    }

    @GetMapping("/colaboradores/{id}")
    public ColaboradorVisao colaborador(UsuarioAutenticado eu, @PathVariable UUID id) {
        Colaborador c = equipe.exigir(eu, id);
        Usuario u = usuarios.findByIdAndEmpresaId(c.getUsuarioId(), eu.empresaId()).orElseThrow();
        return ColaboradorVisao.de(c, u, credenciais.comFacialAtivo(eu.empresaId()).contains(c.getId()));
    }

    @GetMapping("/status")
    public List<StatusService.StatusColaborador> status(UsuarioAutenticado eu) {
        return status.status(eu.empresaId(), equipe.idsVisiveis(eu));
    }

    @GetMapping("/pendencias")
    public List<PendenciaService.Pendencia> pendencias(UsuarioAutenticado eu) {
        return pendencias.pendencias(eu);
    }

    @GetMapping("/colaboradores/{id}/registros")
    public List<RegistroVisao> registros(UsuarioAutenticado eu, @PathVariable UUID id,
                                         @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                         @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        Colaborador c = equipe.exigir(eu, id);
        return RegistroVisao.de(ponto.listar(eu.empresaId(), c.getId(), de, ate));
    }

    @GetMapping("/colaboradores/{id}/jornada")
    public ResumoPeriodo jornada(UsuarioAutenticado eu, @PathVariable UUID id,
                                 @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                 @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        Colaborador c = equipe.exigir(eu, id);
        return jornada.resumo(eu.empresaId(), c.getId(), de, ate);
    }

    @GetMapping("/colaboradores/{id}/ausencias")
    public List<AusenciaVisao> ausenciasDe(UsuarioAutenticado eu, @PathVariable UUID id) {
        return ausencias.doColaborador(eu, id).stream().map(AusenciaVisao::de).toList();
    }

    @GetMapping("/colaboradores/{id}/fechamentos")
    public List<FechamentoVisao> fechamentosDe(UsuarioAutenticado eu, @PathVariable UUID id) {
        equipe.exigir(eu, id);
        return fechamentos.doColaborador(eu, id).stream().map(FechamentoVisao::de).toList();
    }

    @GetMapping("/comprovantes/{registroId}")
    public ComprovanteService.Comprovante comprovante(UsuarioAutenticado eu, @PathVariable UUID registroId) {
        return comprovantes.daEquipe(eu, registroId);
    }

    @GetMapping("/comprovantes/{registroId}/pdf")
    public org.springframework.http.ResponseEntity<byte[]> comprovantePdf(UsuarioAutenticado eu,
                                                                           @PathVariable UUID registroId) {
        return Visoes.pdf(comprovantes.pdf(comprovantes.daEquipe(eu, registroId)));
    }

    // ---- Ajustes ----

    @GetMapping("/ajustes")
    public List<AjusteVisao> ajustes(UsuarioAutenticado eu,
                                     @RequestParam(defaultValue = "PENDENTE") Ajuste.Status status) {
        return comRegistros(ajustes.daEquipe(eu, status));
    }

    @PostMapping("/ajustes/{id}/decisao")
    public AjusteVisao decidirAjuste(UsuarioAutenticado eu, @PathVariable UUID id,
                                     @Valid @RequestBody RhController.Decisao corpo) {
        return comRegistros(List.of(ajustes.decidir(eu, id, corpo.aprovado(), corpo.motivo()))).get(0);
    }

    private List<AjusteVisao> comRegistros(List<Ajuste> lista) {
        List<UUID> ids = lista.stream().map(Ajuste::getRegistroId).filter(Objects::nonNull).toList();
        Map<UUID, RegistroPonto> porId = registros.findAllById(ids).stream()
                .collect(Collectors.toMap(RegistroPonto::getId, Function.identity()));
        return lista.stream().map(a -> AjusteVisao.de(a, porId.get(a.getRegistroId()))).toList();
    }

    // ---- Férias, atestados, abonos e licenças ----

    @GetMapping("/ausencias")
    public List<AusenciaVisao> ausencias(UsuarioAutenticado eu,
                                         @RequestParam(defaultValue = "PENDENTE") AusenciaRepository.Status status) {
        return ausencias.daEquipe(eu, status).stream().map(AusenciaVisao::de).toList();
    }

    public record Lancamento(@jakarta.validation.constraints.NotNull UUID colaboradorId,
                             @Valid @jakarta.validation.constraints.NotNull PontoController.PedidoAusencia ausencia) {
    }

    /** RH ou gestor lança já aprovada (férias combinadas, atestado entregue em papel). */
    @PostMapping("/ausencias")
    @ResponseStatus(HttpStatus.CREATED)
    public AusenciaVisao lancar(UsuarioAutenticado eu, @Valid @RequestBody Lancamento corpo) {
        return AusenciaVisao.de(ausencias.lancar(eu, corpo.colaboradorId(), corpo.ausencia().paraServico()));
    }

    @PostMapping("/ausencias/{id}/decisao")
    public AusenciaVisao decidirAusencia(UsuarioAutenticado eu, @PathVariable UUID id,
                                         @Valid @RequestBody RhController.Decisao corpo) {
        return AusenciaVisao.de(ausencias.decidir(eu, id, corpo.aprovado(), corpo.motivo()));
    }

    @PostMapping("/ausencias/{id}/cancelamento")
    public AusenciaVisao cancelar(UsuarioAutenticado eu, @PathVariable UUID id) {
        return AusenciaVisao.de(ausencias.cancelar(eu, id));
    }
}
