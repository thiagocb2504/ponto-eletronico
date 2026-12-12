package br.com.pontoeletronico.dominio;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Pedidos do titular (LGPD art. 18) e aceites dos termos e da política de privacidade (ADR 0021). */
@Repository
public class TitularRepository {

    public enum Tipo { CONFIRMACAO, ACESSO, CORRECAO, ELIMINACAO, PORTABILIDADE, INFORMACAO, REVOGACAO }

    public enum Situacao { ABERTA, ATENDIDA, RECUSADA }

    public record Solicitacao(UUID id, UUID empresaId, UUID usuarioId, String nome, Tipo tipo, String descricao,
                              Situacao situacao, Instant criadaEm, Instant prazo, String resposta,
                              Instant respondidaEm, UUID respondidaPor) {
    }

    private final JdbcClient jdbc;

    public TitularRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private static final String SELECT = """
            select s.id, s.empresa_id, s.usuario_id, u.nome, s.tipo, s.descricao, s.situacao, s.criada_em, s.prazo,
                   s.resposta, s.respondida_em, s.respondida_por
            from solicitacao_titular s join usuario u on u.id = s.usuario_id
            """;

    private static Solicitacao ler(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new Solicitacao(Jdbc.uuid(rs, "id"), Jdbc.uuid(rs, "empresa_id"), Jdbc.uuid(rs, "usuario_id"),
                rs.getString("nome"), Tipo.valueOf(rs.getString("tipo")), rs.getString("descricao"),
                Situacao.valueOf(rs.getString("situacao")), Jdbc.instante(rs, "criada_em"), Jdbc.instante(rs, "prazo"),
                rs.getString("resposta"), Jdbc.instante(rs, "respondida_em"), Jdbc.uuid(rs, "respondida_por"));
    }

    public UUID inserir(UUID empresaId, UUID usuarioId, Tipo tipo, String descricao, Instant agora, Instant prazo) {
        return jdbc.sql("""
                        insert into solicitacao_titular (empresa_id, usuario_id, tipo, descricao, criada_em, prazo)
                        values (:empresa, :usuario, :tipo, :descricao, :agora, :prazo) returning id
                        """)
                .param("empresa", empresaId).param("usuario", usuarioId).param("tipo", tipo.name())
                .param("descricao", descricao).param("agora", Jdbc.utc(agora)).param("prazo", Jdbc.utc(prazo))
                .query(UUID.class).single();
    }

    public Optional<Solicitacao> buscar(UUID empresaId, UUID id) {
        return jdbc.sql(SELECT + " where s.empresa_id = :empresa and s.id = :id")
                .param("empresa", empresaId).param("id", id).query((rs, i) -> ler(rs)).optional();
    }

    public List<Solicitacao> doUsuario(UUID empresaId, UUID usuarioId) {
        return jdbc.sql(SELECT + " where s.empresa_id = :empresa and s.usuario_id = :usuario order by s.criada_em desc")
                .param("empresa", empresaId).param("usuario", usuarioId).query((rs, i) -> ler(rs)).list();
    }

    public List<Solicitacao> daEmpresa(UUID empresaId) {
        return jdbc.sql(SELECT + " where s.empresa_id = :empresa order by (s.situacao = 'ABERTA') desc, s.prazo")
                .param("empresa", empresaId).query((rs, i) -> ler(rs)).list();
    }

    public void responder(UUID id, Situacao situacao, String resposta, UUID por, Instant em) {
        jdbc.sql("""
                        update solicitacao_titular set situacao = :situacao, resposta = :resposta, respondida_por = :por,
                               respondida_em = :em
                        where id = :id and situacao = 'ABERTA'
                        """)
                .param("id", id).param("situacao", situacao.name()).param("resposta", resposta).param("por", por)
                .param("em", Jdbc.utc(em)).update();
    }

    public boolean aceitou(UUID usuarioId, String versao) {
        return jdbc.sql("select count(*) from aceite_termos where usuario_id = :usuario and versao = :versao")
                .param("usuario", usuarioId).param("versao", versao).query(Long.class).single() > 0;
    }

    public void aceitar(UUID empresaId, UUID usuarioId, String versao) {
        jdbc.sql("""
                        insert into aceite_termos (empresa_id, usuario_id, versao) values (:empresa, :usuario, :versao)
                        on conflict (usuario_id, versao) do nothing
                        """)
                .param("empresa", empresaId).param("usuario", usuarioId).param("versao", versao).update();
    }

    public List<java.util.Map<String, Object>> aceites(UUID usuarioId) {
        return jdbc.sql("select versao, aceito_em from aceite_termos where usuario_id = :usuario order by aceito_em")
                .param("usuario", usuarioId)
                .query((rs, i) -> java.util.Map.<String, Object>of("versao", rs.getString("versao"),
                        "aceitoEm", Jdbc.instante(rs, "aceito_em")))
                .list();
    }
}
