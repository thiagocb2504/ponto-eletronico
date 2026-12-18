package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.ProjetoRepository;
import br.com.pontoeletronico.dominio.ProjetoRepository.Origem;
import br.com.pontoeletronico.dominio.ProjetoRepository.Projeto;
import br.com.pontoeletronico.dominio.RegistroPonto;
import br.com.pontoeletronico.dominio.RegistroPontoRepository;
import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import br.com.pontoeletronico.jornada.Alocacoes;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Projetos e alocação (fase 6). O RH cadastra ou importa do Jira/GitHub; o colaborador escolhe em que projeto está
 * ao iniciar a jornada (RF03) e troca quando quiser; RH e gestor veem as horas por projeto (RF11).
 */
@Service
public class ProjetoService {

    public record MinhaAlocacao(Projeto atual, Instant desde, List<Horas> periodo) {
    }

    public record Horas(UUID projetoId, String projeto, long minutos) {
    }

    public record Pessoa(UUID colaboradorId, String nome, long minutos) {
    }

    public record LinhaProjeto(UUID projetoId, String projeto, Origem origem, boolean ativo, long minutos,
                               List<Pessoa> pessoas) {
    }

    /** @param atual projeto em que a pessoa está agora (null = nenhum escolhido) */
    public record LinhaPessoa(UUID colaboradorId, String nome, String matricula, UUID projetoAtualId,
                              String projetoAtual, long minutos, List<Horas> projetos) {
    }

    public record Alocacao(List<LinhaProjeto> projetos, List<LinhaPessoa> pessoas, long totalMin) {
    }

    public record ResultadoImportacao(int novos, int existentes, List<String> nomes) {
    }

    private final ProjetoRepository projetos;
    private final RegistroPontoRepository registros;
    private final EquipeService equipe;
    private final UsuarioRepository usuarios;
    private final ProjetosExternos externos;
    private final PontoService ponto;
    private final Clock relogio;

    public ProjetoService(ProjetoRepository projetos, RegistroPontoRepository registros, EquipeService equipe,
                          UsuarioRepository usuarios, ProjetosExternos externos, PontoService ponto, Clock relogio) {
        this.projetos = projetos;
        this.registros = registros;
        this.equipe = equipe;
        this.usuarios = usuarios;
        this.externos = externos;
        this.ponto = ponto;
        this.relogio = relogio;
    }

    // ---- Cadastro (RH) ----

    @Transactional(readOnly = true)
    public List<Projeto> todos(UUID empresaId) {
        return projetos.listar(empresaId, false);
    }

    @Transactional(readOnly = true)
    public List<Projeto> ativos(UUID empresaId) {
        return projetos.listar(empresaId, true);
    }

    @Transactional
    public Projeto criar(UUID empresaId, String nome, String descricao) {
        String limpo = nome.strip();
        if (projetos.nomeEmUso(empresaId, limpo, null)) {
            throw ErroApi.conflito("Já existe um projeto com esse nome");
        }
        UUID id = projetos.inserir(empresaId, limpo, vazioComoNulo(descricao), Origem.MANUAL, null);
        return projetos.buscar(empresaId, id).orElseThrow();
    }

    @Transactional
    public Projeto atualizar(UUID empresaId, UUID id, String nome, String descricao, boolean ativo) {
        projetos.buscar(empresaId, id).orElseThrow(() -> ErroApi.naoEncontrado("Projeto"));
        String limpo = nome.strip();
        if (projetos.nomeEmUso(empresaId, limpo, id)) {
            throw ErroApi.conflito("Já existe um projeto com esse nome");
        }
        projetos.atualizar(empresaId, id, limpo, vazioComoNulo(descricao), ativo);
        return projetos.buscar(empresaId, id).orElseThrow();
    }

    /** Importa do GitHub ou do Jira. Projeto que já veio antes não duplica; nome repetido ganha o prefixo da origem. */
    @Transactional
    public ResultadoImportacao importar(UUID empresaId, Origem origem, String conta, String email, String token) {
        List<ProjetosExternos.Externo> lista = switch (origem) {
            case GITHUB -> externos.github(conta, token);
            case JIRA -> externos.jira(conta, email, token);
            case MANUAL -> throw ErroApi.invalido("Escolha GitHub ou Jira");
        };
        int novos = 0;
        int existentes = 0;
        List<String> nomes = new ArrayList<>();
        for (ProjetosExternos.Externo e : lista) {
            if (e.idExterno().isBlank() || e.nome().isBlank()) {
                continue;
            }
            if (projetos.existeExterno(empresaId, origem, e.idExterno())) {
                existentes++;
                continue;
            }
            String nome = e.nome().length() > 180 ? e.nome().substring(0, 180) : e.nome();
            if (projetos.nomeEmUso(empresaId, nome, null)) {
                nome = (origem == Origem.JIRA ? "Jira " : "GitHub ") + e.idExterno();
                if (projetos.nomeEmUso(empresaId, nome, null)) {
                    existentes++;
                    continue;
                }
            }
            projetos.inserir(empresaId, nome, e.descricao(), origem, e.idExterno());
            nomes.add(nome);
            novos++;
        }
        return new ResultadoImportacao(novos, existentes, nomes);
    }

    // ---- Colaborador (RF03) ----

    /** Projeto atual e horas por projeto no período (próprio colaborador). */
    @Transactional(readOnly = true)
    public MinhaAlocacao minha(UsuarioAutenticado eu, LocalDate de, LocalDate ate) {
        UUID colaborador = eu.exigirColaborador();
        Map<UUID, Projeto> porId = projetos.listar(eu.empresaId(), false).stream()
                .collect(Collectors.toMap(Projeto::id, Function.identity()));
        var aberta = projetos.alocacaoAberta(eu.empresaId(), colaborador);
        Map<UUID, Long> minutos = minutosPorColaborador(eu.empresaId(), List.of(colaborador), de, ate)
                .getOrDefault(colaborador, Map.of());
        return new MinhaAlocacao(aberta.map(a -> porId.get(a.projetoId())).orElse(null),
                aberta.map(Alocacoes.Alocacao::inicio).orElse(null), horas(minutos, porId));
    }

    /** Escolhe (ou troca) o projeto atual; {@code projetoId} null encerra a alocação. */
    @Transactional
    public void escolher(UsuarioAutenticado eu, UUID projetoId) {
        UUID colaborador = eu.exigirColaborador();
        Instant agora = relogio.instant();
        if (projetoId != null) {
            Projeto p = projetos.buscar(eu.empresaId(), projetoId).orElseThrow(() -> ErroApi.naoEncontrado("Projeto"));
            if (!p.ativo()) {
                throw ErroApi.invalido("Este projeto foi encerrado pelo RH");
            }
            var aberta = projetos.alocacaoAberta(eu.empresaId(), colaborador);
            if (aberta.isPresent() && aberta.get().projetoId().equals(projetoId)) {
                return; // já está nele
            }
        }
        projetos.fecharAberta(eu.empresaId(), colaborador, agora);
        if (projetoId != null) {
            projetos.abrir(eu.empresaId(), colaborador, projetoId, agora);
        }
    }

    // ---- Equipe (RF11) ----

    @Transactional(readOnly = true)
    public Alocacao alocacao(UsuarioAutenticado eu, LocalDate de, LocalDate ate) {
        List<Colaborador> visiveis = equipe.colaboradores(eu).stream().filter(c -> c.vigenteEntre(de, ate)).toList();
        List<UUID> ids = visiveis.stream().map(Colaborador::getId).toList();
        Map<UUID, Projeto> porId = projetos.listar(eu.empresaId(), false).stream()
                .collect(Collectors.toMap(Projeto::id, Function.identity()));
        Map<UUID, Map<UUID, Long>> minutos = minutosPorColaborador(eu.empresaId(), ids, de, ate);
        Map<UUID, Usuario> nomes = usuarios.findByEmpresaId(eu.empresaId()).stream()
                .collect(Collectors.toMap(Usuario::getId, Function.identity()));
        Map<UUID, Colaborador> colaboradores = visiveis.stream().collect(Collectors.toMap(Colaborador::getId, Function.identity()));
        Function<UUID, String> nome = id -> {
            Colaborador c = colaboradores.get(id);
            Usuario u = nomes.get(c.getUsuarioId());
            return u == null ? c.getMatricula() : u.getNome();
        };

        List<LinhaPessoa> pessoas = new ArrayList<>();
        Map<UUID, List<Pessoa>> pessoasPorProjeto = new HashMap<>();
        long total = 0;
        for (Colaborador c : visiveis) {
            Map<UUID, Long> doColab = minutos.getOrDefault(c.getId(), Map.of());
            doColab.forEach((projeto, min) -> {
                if (min > 0) {
                    pessoasPorProjeto.computeIfAbsent(projeto, k -> new ArrayList<>())
                            .add(new Pessoa(c.getId(), nome.apply(c.getId()), min));
                }
            });
            long soma = doColab.values().stream().mapToLong(Long::longValue).sum();
            total += soma;
            var aberta = projetos.alocacaoAberta(eu.empresaId(), c.getId());
            UUID atual = aberta.map(Alocacoes.Alocacao::projetoId).orElse(null);
            pessoas.add(new LinhaPessoa(c.getId(), nome.apply(c.getId()), c.getMatricula(), atual,
                    atual == null ? null : porId.get(atual).nome(), soma, horas(doColab, porId)));
        }
        List<LinhaProjeto> linhas = porId.values().stream()
                .filter(p -> p.ativo() || pessoasPorProjeto.containsKey(p.id()))
                .map(p -> {
                    List<Pessoa> lista = pessoasPorProjeto.getOrDefault(p.id(), List.of()).stream()
                            .sorted(Comparator.comparingLong(Pessoa::minutos).reversed()).toList();
                    return new LinhaProjeto(p.id(), p.nome(), p.origem(), p.ativo(),
                            lista.stream().mapToLong(Pessoa::minutos).sum(), lista);
                })
                .sorted(Comparator.comparingLong(LinhaProjeto::minutos).reversed().thenComparing(LinhaProjeto::projeto))
                .toList();
        pessoas.sort(Comparator.comparing(LinhaPessoa::nome));
        return new Alocacao(linhas, pessoas, total);
    }

    /** colaborador → projeto → minutos trabalhados nele no período. */
    private Map<UUID, Map<UUID, Long>> minutosPorColaborador(UUID empresaId, List<UUID> colaboradores, LocalDate de,
                                                             LocalDate ate) {
        ZoneId zona = ponto.zonaDa(empresaId);
        PontoService.Intervalo intervalo = PontoService.Intervalo.de(de, ate, zona);
        Instant agora = relogio.instant();
        Instant fim = intervalo.fim().isBefore(agora) ? intervalo.fim() : agora;
        Map<UUID, List<Alocacoes.Alocacao>> alocacoes = projetos
                .alocacoesEntre(empresaId, colaboradores, intervalo.inicio(), intervalo.fim()).stream()
                .collect(Collectors.groupingBy(ProjetoRepository.LinhaAlocacao::colaboradorId,
                        Collectors.mapping(ProjetoRepository.LinhaAlocacao::alocacao, Collectors.toList())));
        Map<UUID, Map<UUID, Long>> resultado = new HashMap<>();
        alocacoes.forEach((colaborador, lista) -> {
            List<Alocacoes.Periodo> trabalhados = Alocacoes.periodosTrabalhados(registros
                    .marcacoesValidas(empresaId, colaborador, intervalo.inicio(), intervalo.fim()).stream()
                    .map(RegistroPonto::paraMarcacao).toList(), fim).stream()
                    .map(p -> new Alocacoes.Periodo(p.inicio(), p.fim().isAfter(fim) ? fim : p.fim()))
                    .filter(p -> p.fim().isAfter(p.inicio()))
                    .toList();
            resultado.put(colaborador, Alocacoes.minutosPorProjeto(lista, trabalhados, fim));
        });
        return resultado;
    }

    private static List<Horas> horas(Map<UUID, Long> minutos, Map<UUID, Projeto> porId) {
        return minutos.entrySet().stream()
                .filter(e -> e.getValue() > 0 && porId.containsKey(e.getKey()))
                .map(e -> new Horas(e.getKey(), porId.get(e.getKey()).nome(), e.getValue()))
                .sorted(Comparator.comparingLong(Horas::minutos).reversed())
                .toList();
    }

    private static String vazioComoNulo(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }
}
