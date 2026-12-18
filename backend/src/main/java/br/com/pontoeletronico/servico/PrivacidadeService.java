package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.AjusteRepository;
import br.com.pontoeletronico.dominio.AusenciaRepository;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.ColaboradorRepository;
import br.com.pontoeletronico.dominio.CredencialRepository;
import br.com.pontoeletronico.dominio.DispositivoRepository;
import br.com.pontoeletronico.dominio.FechamentoRepository;
import br.com.pontoeletronico.dominio.LocalizacaoRepository;
import br.com.pontoeletronico.dominio.RegistroPonto;
import br.com.pontoeletronico.dominio.RegistroPontoRepository;
import br.com.pontoeletronico.dominio.TipoCredencial;
import br.com.pontoeletronico.dominio.TitularRepository;
import br.com.pontoeletronico.dominio.TitularRepository.Situacao;
import br.com.pontoeletronico.dominio.TitularRepository.Solicitacao;
import br.com.pontoeletronico.dominio.TitularRepository.Tipo;
import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import br.com.pontoeletronico.seguranca.CofreDados;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * LGPD (ADR 0021): o titular baixa os próprios dados (acesso e portabilidade, art. 18, II e V), faz pedidos ao RH
 * (correção, eliminação, informação...) com prazo de 15 dias (art. 19, II) e aceita cada versão dos termos.
 * O que é obrigação legal (marcações, NSR, comprovantes) não é eliminado a pedido: o RH responde explicando.
 */
@Service
public class PrivacidadeService {

    /** Versão vigente dos termos de uso e da política de privacidade (docs/lgpd). Mudou o texto, mude a versão. */
    public static final String VERSAO_TERMOS = "2026-12-12";
    static final Duration PRAZO = Duration.ofDays(15);

    public record SituacaoTermos(String versao, boolean aceito) {
    }

    private final TitularRepository titular;
    private final UsuarioRepository usuarios;
    private final ColaboradorRepository colaboradores;
    private final CredencialRepository credenciais;
    private final DispositivoRepository dispositivos;
    private final RegistroPontoRepository registros;
    private final AusenciaRepository ausencias;
    private final AjusteRepository ajustes;
    private final FechamentoRepository fechamentos;
    private final LocalizacaoRepository localizacoes;
    private final CofreDados cofre;
    private final Clock relogio;

    public PrivacidadeService(TitularRepository titular, UsuarioRepository usuarios, ColaboradorRepository colaboradores,
                              CredencialRepository credenciais, DispositivoRepository dispositivos,
                              RegistroPontoRepository registros, AusenciaRepository ausencias, AjusteRepository ajustes,
                              FechamentoRepository fechamentos, LocalizacaoRepository localizacoes, CofreDados cofre,
                              Clock relogio) {
        this.titular = titular;
        this.usuarios = usuarios;
        this.colaboradores = colaboradores;
        this.credenciais = credenciais;
        this.dispositivos = dispositivos;
        this.registros = registros;
        this.ausencias = ausencias;
        this.ajustes = ajustes;
        this.fechamentos = fechamentos;
        this.localizacoes = localizacoes;
        this.cofre = cofre;
        this.relogio = relogio;
    }

    // ---- Termos ----

    @Transactional(readOnly = true)
    public SituacaoTermos termos(UsuarioAutenticado eu) {
        return new SituacaoTermos(VERSAO_TERMOS, titular.aceitou(eu.usuarioId(), VERSAO_TERMOS));
    }

    @Transactional
    public SituacaoTermos aceitar(UsuarioAutenticado eu, String versao) {
        if (!VERSAO_TERMOS.equals(versao)) {
            throw ErroApi.conflito("Os termos mudaram: recarregue a página para ler a versão atual");
        }
        titular.aceitar(eu.empresaId(), eu.usuarioId(), versao);
        return termos(eu);
    }

    // ---- Pedidos do titular ----

    @Transactional
    public Solicitacao solicitar(UsuarioAutenticado eu, Tipo tipo, String descricao) {
        Instant agora = relogio.instant();
        UUID id = titular.inserir(eu.empresaId(), eu.usuarioId(), tipo, descricao.trim(), agora, agora.plus(PRAZO));
        return titular.buscar(eu.empresaId(), id).orElseThrow();
    }

    @Transactional(readOnly = true)
    public List<Solicitacao> minhas(UsuarioAutenticado eu) {
        return titular.doUsuario(eu.empresaId(), eu.usuarioId());
    }

    @Transactional(readOnly = true)
    public List<Solicitacao> daEmpresa(UsuarioAutenticado eu) {
        return titular.daEmpresa(eu.empresaId());
    }

    @Transactional
    public Solicitacao responder(UsuarioAutenticado eu, UUID id, boolean atendida, String resposta) {
        Solicitacao s = titular.buscar(eu.empresaId(), id).orElseThrow(() -> ErroApi.naoEncontrado("Pedido"));
        if (s.situacao() != Situacao.ABERTA) {
            throw ErroApi.conflito("Este pedido já foi respondido");
        }
        if (resposta == null || resposta.isBlank()) {
            throw ErroApi.invalido("Escreva a resposta para o titular");
        }
        titular.responder(id, atendida ? Situacao.ATENDIDA : Situacao.RECUSADA, resposta.trim(), eu.usuarioId(),
                relogio.instant());
        return titular.buscar(eu.empresaId(), id).orElseThrow();
    }

    // ---- Meus dados (acesso e portabilidade) ----

    /** Tudo o que o sistema guarda sobre quem pede, em formato aberto (JSON). Nunca inclui hashes nem templates. */
    @Transactional(readOnly = true)
    public Map<String, Object> meusDados(UsuarioAutenticado eu) {
        Usuario u = usuarios.findByIdAndEmpresaId(eu.usuarioId(), eu.empresaId())
                .orElseThrow(() -> ErroApi.naoEncontrado("Usuário"));
        Map<String, Object> dados = new LinkedHashMap<>();
        dados.put("geradoEm", relogio.instant());
        dados.put("aviso", "Cópia dos seus dados pessoais neste sistema (LGPD art. 18, II e V). Senha, PIN, RG e o "
                + "cadastro facial não aparecem: só guardamos versões irreversíveis ou cifradas deles.");
        dados.put("conta", Map.of("nome", u.getNome(), "email", u.getEmail(), "perfil", u.getPerfil().name(),
                "ativo", u.isAtivo()));
        dados.put("aceitesDosTermos", titular.aceites(u.getId()));
        dados.put("pedidosLgpd", titular.doUsuario(eu.empresaId(), u.getId()).stream()
                .map(s -> mapa("tipo", s.tipo(), "descricao", s.descricao(), "situacao", s.situacao(),
                        "criadaEm", s.criadaEm(), "resposta", s.resposta(), "respondidaEm", s.respondidaEm()))
                .toList());
        colaboradores.findByUsuarioId(u.getId()).filter(c -> c.getEmpresaId().equals(eu.empresaId()))
                .ifPresent(c -> dados.put("colaborador", doColaborador(c)));
        return dados;
    }

    private Map<String, Object> doColaborador(Colaborador c) {
        UUID id = c.getId();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("matricula", c.getMatricula());
        m.put("cargo", c.getCargo());
        m.put("dataAdmissao", c.getDataAdmissao());
        m.put("dataDesligamento", c.getDataDesligamento());
        m.put("escala", c.getEscala().descricao());
        m.put("entradaPrevista", c.getEntradaPrevista());
        m.put("cpf", cofre.decifrarCpf(id, c.getCpfCifrado()));
        m.put("pontoPeloCelular", c.isPontoCelular()
                ? mapa("area", c.getAreaNome(), "raioM", c.getAreaRaioM()) : false);
        m.put("formasDeEntrar", credenciais.findByColaboradorIdAndAtivoTrue(id).stream()
                .map(cr -> cr.getTipo() == TipoCredencial.FACIAL
                        ? mapa("tipo", "FACIAL", "consentimentoEm", cr.getConsentimentoEm(), "amostras", cr.getAmostras())
                        : mapa("tipo", cr.getTipo().name()))
                .toList());
        m.put("computadoresAutorizados", dispositivos.findByColaboradorIdAndAtivoTrue(id).stream()
                .map(d -> mapa("sistema", d.getSistema().name(), "serial", d.getSerial(),
                        "ultimoSinal", d.getUltimoHeartbeat()))
                .toList());
        List<RegistroPonto> todos = registros.findByEmpresaIdAndColaboradorIdAndMomentoGreaterThanEqualAndMomentoLessThanOrderByMomento(
                c.getEmpresaId(), id, Instant.EPOCH, relogio.instant().plus(Duration.ofDays(1)));
        var areas = localizacoes.dosRegistros(todos.stream().map(RegistroPonto::getId).toList());
        m.put("marcacoes", todos.stream().map(r -> {
            Map<String, Object> x = mapa("id", r.getId(), "tipo", r.getTipo(), "momento", r.getMomento(),
                    "recebidoEm", r.getRecebidoEm(), "origem", r.getOrigem());
            var a = areas.get(r.getId());
            if (a != null) {
                x.put("distanciaDaAreaM", a.distanciaM());
                x.put("dentroDaArea", a.dentro());
            }
            return x;
        }).toList());
        m.put("ausencias", ausencias.doColaborador(c.getEmpresaId(), id).stream()
                .map(a -> mapa("tipo", a.tipo(), "inicio", a.inicio(), "fim", a.fim(), "minutos", a.minutos(),
                        "motivo", a.motivo(), "status", a.status()))
                .toList());
        m.put("ajustes", ajustes.findByEmpresaIdAndColaboradorIdOrderBySolicitadoEmDesc(c.getEmpresaId(), id).stream()
                .map(a -> mapa("tipo", a.getTipo(), "novoTipo", a.getNovoTipo(), "novoMomento", a.getNovoMomento(),
                        "justificativa", a.getJustificativa(), "status", a.getStatus(), "solicitadoEm", a.getSolicitadoEm(),
                        "motivoDecisao", a.getMotivoDecisao()))
                .toList());
        m.put("fechamentos", fechamentos.doColaborador(c.getEmpresaId(), id));
        Instant fimDosTempos = Instant.parse("9999-01-01T00:00:00Z");
        // Fase 5: só o estado agregado (ativo/ocioso) e a justificativa que a própria pessoa deu.
        m.put("atividade", atividades.entre(c.getEmpresaId(), List.of(id), Instant.EPOCH, fimDosTempos).stream()
                .map(l -> mapa("inicio", l.trecho().inicio(), "fim", l.trecho().fim(), "estado", l.trecho().estado(),
                        "justificativa", l.trecho().justificativa(), "texto", l.trecho().texto()))
                .toList());
        // Fase 6: em que projeto a pessoa disse estar e quando.
        Map<UUID, String> nomesProjetos = new java.util.HashMap<>();
        projetos.listar(c.getEmpresaId(), false).forEach(p -> nomesProjetos.put(p.id(), p.nome()));
        m.put("alocacoesEmProjetos", projetos.alocacoesEntre(c.getEmpresaId(), List.of(id), Instant.EPOCH, fimDosTempos)
                .stream().map(l -> mapa("projeto", nomesProjetos.get(l.alocacao().projetoId()),
                        "inicio", l.alocacao().inicio(), "fim", l.alocacao().fim()))
                .toList());
        return m;
    }

    private br.com.pontoeletronico.dominio.AtividadeRepository atividades;
    private br.com.pontoeletronico.dominio.ProjetoRepository projetos;

    @org.springframework.beans.factory.annotation.Autowired
    void fases5e6(br.com.pontoeletronico.dominio.AtividadeRepository atividades,
                  br.com.pontoeletronico.dominio.ProjetoRepository projetos) {
        this.atividades = atividades;
        this.projetos = projetos;
    }

    /** Mapa que aceita valor nulo (Map.of não aceita). */
    private static Map<String, Object> mapa(Object... pares) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < pares.length; i += 2) {
            m.put((String) pares[i], pares[i + 1]);
        }
        return m;
    }
}
