package br.com.pontoeletronico.dominio;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Códigos de primeiro acesso (uso único, com validade). Só o hash do código fica no banco. */
@Repository
public class CodigoAcessoRepository {

    public record Codigo(UUID id, UUID colaboradorId, String hash, Instant expiraEm) {
    }

    private final JdbcClient jdbc;

    public CodigoAcessoRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Gera um novo e invalida os anteriores ainda não usados. */
    public void substituir(UUID empresaId, UUID colaboradorId, String hash, UUID criadoPor, Instant agora,
                           Instant expiraEm) {
        jdbc.sql("update codigo_acesso set expira_em = :agora where colaborador_id = :colab and usado_em is null"
                        + " and expira_em > :agora")
                .param("colab", colaboradorId).param("agora", Jdbc.utc(agora)).update();
        jdbc.sql("insert into codigo_acesso (empresa_id, colaborador_id, codigo_hash, criado_por, criado_em, expira_em)"
                        + " values (:empresa, :colab, :hash, :por, :agora, :expira)")
                .param("empresa", empresaId).param("colab", colaboradorId).param("hash", hash).param("por", criadoPor)
                .param("agora", Jdbc.utc(agora)).param("expira", Jdbc.utc(expiraEm)).update();
    }

    public List<Codigo> validos(UUID colaboradorId, Instant agora) {
        return jdbc.sql("select id, colaborador_id, codigo_hash, expira_em from codigo_acesso"
                        + " where colaborador_id = :colab and usado_em is null and expira_em > :agora")
                .param("colab", colaboradorId).param("agora", Jdbc.utc(agora))
                .query((rs, i) -> new Codigo(Jdbc.uuid(rs, "id"), Jdbc.uuid(rs, "colaborador_id"),
                        rs.getString("codigo_hash"), Jdbc.instante(rs, "expira_em")))
                .list();
    }

    public void usar(UUID id, Instant agora) {
        jdbc.sql("update codigo_acesso set usado_em = :agora where id = :id")
                .param("agora", Jdbc.utc(agora)).param("id", id).update();
    }
}
