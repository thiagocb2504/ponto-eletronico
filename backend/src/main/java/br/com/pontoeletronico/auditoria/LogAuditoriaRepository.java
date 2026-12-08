package br.com.pontoeletronico.auditoria;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Log de auditoria: somente inserção (o banco bloqueia UPDATE/DELETE). */
@Repository
public class LogAuditoriaRepository {

    public record Entrada(long id, UUID usuarioId, String usuarioNome, String acao, String alvo, Integer status, Instant momento,
                          String ip) {
    }

    private final JdbcClient jdbc;

    public LogAuditoriaRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void registrar(UUID empresaId, UUID usuarioId, String acao, String alvo, int status, String ip) {
        jdbc.sql("""
                        insert into log_auditoria (empresa_id, usuario_id, acao, alvo, status, ip)
                        values (:empresaId, :usuarioId, :acao, :alvo, :status, :ip)
                        """)
                .param("empresaId", empresaId)
                .param("usuarioId", usuarioId)
                .param("acao", limitar(acao, 120))
                .param("alvo", limitar(alvo, 500))
                .param("status", status)
                .param("ip", limitar(ip, 45))
                .update();
    }

    public List<Entrada> listar(UUID empresaId, Instant de, Instant ate, int limite) {
        return jdbc.sql("""
                        select l.id, l.usuario_id, u.nome as usuario_nome, l.acao, l.alvo, l.status, l.momento, l.ip
                        from log_auditoria l
                        left join usuario u on u.id = l.usuario_id
                        where l.empresa_id = :empresaId and l.momento >= :de and l.momento < :ate
                        order by l.momento desc, l.id desc
                        limit :limite
                        """)
                .param("empresaId", empresaId)
                .param("de", OffsetDateTime.ofInstant(de, ZoneOffset.UTC))
                .param("ate", OffsetDateTime.ofInstant(ate, ZoneOffset.UTC))
                .param("limite", limite)
                .query((rs, i) -> new Entrada(
                        rs.getLong("id"),
                        rs.getObject("usuario_id", UUID.class),
                        rs.getString("usuario_nome"),
                        rs.getString("acao"),
                        rs.getString("alvo"),
                        (Integer) rs.getObject("status"),
                        rs.getObject("momento", OffsetDateTime.class).toInstant(),
                        rs.getString("ip")))
                .list();
    }

    private static String limitar(String valor, int tamanho) {
        return valor == null || valor.length() <= tamanho ? valor : valor.substring(0, tamanho);
    }
}
