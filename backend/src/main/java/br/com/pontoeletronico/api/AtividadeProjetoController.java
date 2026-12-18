package br.com.pontoeletronico.api;

import br.com.pontoeletronico.dominio.ProjetoRepository;
import br.com.pontoeletronico.jornada.Atividade;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import br.com.pontoeletronico.servico.AtividadeService;
import br.com.pontoeletronico.servico.ProjetoService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Fase 5 (atividade agregada: RF04, RF05, RF10, RF15) e fase 6 (projetos: RF03, RF11).
 * Colaborador em /api/ponto, acompanhamento em /api/equipe (RH ou gestor da equipe), cadastro em /api/rh.
 */
@RestController
public class AtividadeProjetoController {

    public record Trecho(@NotNull UUID id, @NotNull Instant inicio, @NotNull Instant fim, @NotNull Atividade.Estado estado) {
    }

    public record LoteAtividade(@NotEmpty @Size(max = AtividadeService.LOTE_MAXIMO) List<@Valid @NotNull Trecho> trechos) {
    }

    public record Justificativa(@NotNull Instant inicio, @NotNull Instant fim,
                                @NotNull Atividade.Justificativa justificativa, @Size(max = 200) String texto,
                                @NotNull LocalDate de, @NotNull LocalDate ate) {
    }

    public record Escolha(UUID projetoId) {
    }

    public record NovoProjeto(@NotBlank @Size(max = 180) String nome, @Size(max = 500) String descricao) {
    }

    public record EdicaoProjeto(@NotBlank @Size(max = 180) String nome, @Size(max = 500) String descricao,
                                @NotNull Boolean ativo) {
    }

    /** @param conta organização/usuário do GitHub ou site do Jira (minhaempresa.atlassian.net) */
    public record Importacao(@NotNull ProjetoRepository.Origem origem, @NotBlank @Size(max = 120) String conta,
                             @Size(max = 200) String email, @Size(max = 500) String token) {
    }

    private final AtividadeService atividade;
    private final ProjetoService projetos;

    public AtividadeProjetoController(AtividadeService atividade, ProjetoService projetos) {
        this.atividade = atividade;
        this.projetos = projetos;
    }

    // ---- Atividade: colaborador ----

    /** RF15: trechos ATIVO/OCIOSO medidos no navegador autorizado (idempotente pelo id). */
    @PostMapping("/api/ponto/atividade")
    public Map<String, Integer> registrarAtividade(UsuarioAutenticado eu, @Valid @RequestBody LoteAtividade lote) {
        return Map.of("novos", atividade.registrar(eu, lote.trechos().stream()
                .map(t -> new AtividadeService.NovoTrecho(t.id(), t.inicio(), t.fim(), t.estado())).toList()));
    }

    /** RF04: a própria atividade e os alertas de ociosidade. */
    @GetMapping("/api/ponto/atividade")
    public Atividade.Resumo minhaAtividade(UsuarioAutenticado eu,
                                           @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                           @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return atividade.minha(eu, de, ate);
    }

    /** RF05: justificar uma ociosidade longa. */
    @PostMapping("/api/ponto/atividade/justificativa")
    public Atividade.Resumo justificar(UsuarioAutenticado eu, @Valid @RequestBody Justificativa corpo) {
        return atividade.justificar(eu, corpo.inicio(), corpo.fim(), corpo.justificativa(), corpo.texto(),
                corpo.de(), corpo.ate());
    }

    // ---- Atividade: equipe ----

    /** RF10: média de tempo ocioso e alertas acima de 25 min por colaborador. */
    @GetMapping("/api/equipe/atividade")
    public List<AtividadeService.LinhaEquipe> atividadeDaEquipe(UsuarioAutenticado eu,
                                                                @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                                                @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return atividade.equipe(eu, de, ate);
    }

    @GetMapping("/api/equipe/colaboradores/{id}/atividade")
    public Atividade.Resumo atividadeDe(UsuarioAutenticado eu, @PathVariable UUID id,
                                        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return atividade.doColaborador(eu, id, de, ate);
    }

    // ---- Projetos: colaborador (RF03) ----

    @GetMapping("/api/ponto/projetos")
    public List<ProjetoRepository.Projeto> projetosAtivos(UsuarioAutenticado eu) {
        eu.exigirColaborador();
        return projetos.ativos(eu.empresaId());
    }

    @GetMapping("/api/ponto/alocacao")
    public ProjetoService.MinhaAlocacao minhaAlocacao(UsuarioAutenticado eu,
                                                      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                                      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return projetos.minha(eu, de, ate);
    }

    @PutMapping("/api/ponto/alocacao")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void escolherProjeto(UsuarioAutenticado eu, @RequestBody Escolha corpo) {
        projetos.escolher(eu, corpo.projetoId());
    }

    // ---- Projetos: equipe (RF11) ----

    @GetMapping("/api/equipe/alocacao")
    public ProjetoService.Alocacao alocacao(UsuarioAutenticado eu,
                                            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return projetos.alocacao(eu, de, ate);
    }

    // ---- Projetos: cadastro (RH) ----

    @GetMapping("/api/rh/projetos")
    public List<ProjetoRepository.Projeto> todosProjetos(UsuarioAutenticado eu) {
        return projetos.todos(eu.empresaId());
    }

    @PostMapping("/api/rh/projetos")
    @ResponseStatus(HttpStatus.CREATED)
    public ProjetoRepository.Projeto criarProjeto(UsuarioAutenticado eu, @Valid @RequestBody NovoProjeto corpo) {
        return projetos.criar(eu.empresaId(), corpo.nome(), corpo.descricao());
    }

    @PutMapping("/api/rh/projetos/{id}")
    public ProjetoRepository.Projeto editarProjeto(UsuarioAutenticado eu, @PathVariable UUID id,
                                                   @Valid @RequestBody EdicaoProjeto corpo) {
        return projetos.atualizar(eu.empresaId(), id, corpo.nome(), corpo.descricao(), corpo.ativo());
    }

    /** Integração Jira/GitHub: importa a lista de projetos. O token serve só para esta chamada e não é guardado. */
    @PostMapping("/api/rh/projetos/importacao")
    public ProjetoService.ResultadoImportacao importarProjetos(UsuarioAutenticado eu, @Valid @RequestBody Importacao corpo) {
        return projetos.importar(eu.empresaId(), corpo.origem(), corpo.conta(), corpo.email(), corpo.token());
    }
}
