package br.com.pontoeletronico.dominio;

import br.com.pontoeletronico.jornada.Alocacoes;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Projetos da empresa e alocação dos colaboradores (fase 6). */
@Repository
public class ProjetoRepository {

    public enum Origem { MANUAL, JIRA, GITHUB }

    public record Projeto(UUID id, String nome, String descricao, Origem origem, String idExterno, boolean ativo) {
    }

    public record LinhaAlocacao(UUID colaboradorId, Alocacoes.Alocacao alocacao) {
    }

    private final JdbcClient jdbc;

    public ProjetoRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private static final String COLUNAS = "id, nome, descricao, origem, id_externo, ativo";

    private static Projeto projeto(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new Projeto(Jdbc.uuid(rs, "id"), rs.getString("nome"), rs.getString("descricao"),
                Origem.valueOf(rs.getString("origem")), rs.getString("id_externo"), rs.getBoolean("ativo"));
    }

    public List<Projeto> listar(UUID empresaId, boolean apenasAtivos) {
        return jdbc.sql("select " + COLUNAS + " from projeto where empresa_id = :empresa"
                        + (apenasAtivos ? " and ativo" : "") + " order by lower(nome)")
                .param("empresa", empresaId)
                .query((rs, i) -> projeto(rs)).list();
    }

    public Optional<Projeto> buscar(UUID empresaId, UUID id) {
        return jdbc.sql("select " + COLUNAS + " from projeto where empresa_id = :empresa and id = :id")
                .param("empresa", empresaId).param("id", id)
                .query((rs, i) -> projeto(rs)).optional();
    }

    public boolean nomeEmUso(UUID empresaId, String nome, UUID excetoId) {
        return jdbc.sql("""
                        select count(*) from projeto
                        where empresa_id = :empresa and lower(nome) = lower(:nome) and (:exceto::uuid is null or id <> :exceto)
                        """)
                .param("empresa", empresaId).param("nome", nome).param("exceto", excetoId)
                .query(Long.class).single() > 0;
    }

    public UUID inserir(UUID empresaId, String nome, String descricao, Origem origem, String idExterno) {
        return jdbc.sql("""
                        insert into projeto (empresa_id, nome, descricao, origem, id_externo)
                        values (:empresa, :nome, :descricao, :origem, :externo) returning id
                        """)
                .param("empresa", empresaId).param("nome", nome).param("descricao", descricao)
                .param("origem", origem.name()).param("externo", idExterno)
                .query(UUID.class).single();
    }

    public boolean existeExterno(UUID empresaId, Origem origem, String idExterno) {
        return jdbc.sql("select count(*) from projeto where empresa_id = :empresa and origem = :origem and id_externo = :externo")
                .param("empresa", empresaId).param("origem", origem.name()).param("externo", idExterno)
                .query(Long.class).single() > 0;
    }

    public boolean atualizar(UUID empresaId, UUID id, String nome, String descricao, boolean ativo) {
        return jdbc.sql("""
                        update projeto set nome = :nome, descricao = :descricao, ativo = :ativo
                        where empresa_id = :empresa and id = :id
                        """)
                .param("nome", nome).param("descricao", descricao).param("ativo", ativo)
                .param("empresa", empresaId).param("id", id)
                .update() == 1;
    }

    // ---- Alocação ----

    public Optional<Alocacoes.Alocacao> alocacaoAberta(UUID empresaId, UUID colaboradorId) {
        return jdbc.sql("""
                        select projeto_id, inicio, fim from alocacao_projeto
                        where empresa_id = :empresa and colaborador_id = :colaborador and fim is null
                        """)
                .param("empresa", empresaId).param("colaborador", colaboradorId)
                .query((rs, i) -> new Alocacoes.Alocacao(Jdbc.uuid(rs, "projeto_id"), Jdbc.instante(rs, "inicio"), null))
                .optional();
    }

    /** Fecha a alocação aberta (se houver) em {@code agora}. Alocações sem duração são apagadas (troca no mesmo instante). */
    public void fecharAberta(UUID empresaId, UUID colaboradorId, Instant agora) {
        jdbc.sql("""
                        delete from alocacao_projeto
                        where empresa_id = :empresa and colaborador_id = :colaborador and fim is null and inicio >= :agora
                        """)
                .param("empresa", empresaId).param("colaborador", colaboradorId).param("agora", Jdbc.utc(agora))
                .update();
        jdbc.sql("""
                        update alocacao_projeto set fim = :agora
                        where empresa_id = :empresa and colaborador_id = :colaborador and fim is null
                        """)
                .param("empresa", empresaId).param("colaborador", colaboradorId).param("agora", Jdbc.utc(agora))
                .update();
    }

    public void abrir(UUID empresaId, UUID colaboradorId, UUID projetoId, Instant inicio) {
        jdbc.sql("""
                        insert into alocacao_projeto (empresa_id, colaborador_id, projeto_id, inicio)
                        values (:empresa, :colaborador, :projeto, :inicio)
                        """)
                .param("empresa", empresaId).param("colaborador", colaboradorId).param("projeto", projetoId)
                .param("inicio", Jdbc.utc(inicio))
                .update();
    }

    /** Alocações que tocam o intervalo; {@code colaboradores} null = todos da empresa. */
    public List<LinhaAlocacao> alocacoesEntre(UUID empresaId, Collection<UUID> colaboradores, Instant de, Instant ate) {
        if (colaboradores != null && colaboradores.isEmpty()) {
            return List.of();
        }
        String filtro = colaboradores == null ? "" : " and colaborador_id in (:colaboradores)";
        var consulta = jdbc.sql("""
                        select colaborador_id, projeto_id, inicio, fim from alocacao_projeto
                        where empresa_id = :empresa and inicio < :ate and (fim is null or fim > :de)
                        """ + filtro + " order by inicio")
                .param("empresa", empresaId).param("de", Jdbc.utc(de)).param("ate", Jdbc.utc(ate));
        if (colaboradores != null) {
            consulta = consulta.param("colaboradores", colaboradores);
        }
        return consulta.query((rs, i) -> new LinhaAlocacao(Jdbc.uuid(rs, "colaborador_id"), new Alocacoes.Alocacao(
                        Jdbc.uuid(rs, "projeto_id"), Jdbc.instante(rs, "inicio"), Jdbc.instante(rs, "fim"))))
                .list();
    }
}
