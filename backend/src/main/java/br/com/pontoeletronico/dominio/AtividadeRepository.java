package br.com.pontoeletronico.dominio;

import br.com.pontoeletronico.jornada.Atividade;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Trechos de atividade agregada (fase 5). Só estado ATIVO/OCIOSO e a justificativa dada pelo próprio colaborador. */
@Repository
public class AtividadeRepository {

    public record Linha(UUID colaboradorId, Atividade.Trecho trecho) {
    }

    private final JdbcClient jdbc;

    public AtividadeRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Idempotente pelo id do cliente: reenviar o mesmo trecho não duplica. Devolve se gravou. */
    public boolean inserir(UUID empresaId, UUID colaboradorId, UUID idCliente, Instant inicio, Instant fim,
                           Atividade.Estado estado) {
        return jdbc.sql("""
                        insert into evento_atividade (empresa_id, colaborador_id, id_cliente, inicio, fim, estado)
                        values (:empresa, :colaborador, :cliente, :inicio, :fim, :estado)
                        on conflict do nothing
                        """)
                .param("empresa", empresaId).param("colaborador", colaboradorId).param("cliente", idCliente)
                .param("inicio", Jdbc.utc(inicio)).param("fim", Jdbc.utc(fim)).param("estado", estado.name())
                .update() == 1;
    }

    /** Trechos que começam no intervalo; {@code colaboradores} null = todos da empresa. */
    public List<Linha> entre(UUID empresaId, Collection<UUID> colaboradores, Instant de, Instant ate) {
        if (colaboradores != null && colaboradores.isEmpty()) {
            return List.of();
        }
        String filtro = colaboradores == null ? "" : " and colaborador_id in (:colaboradores)";
        var consulta = jdbc.sql("""
                        select colaborador_id, inicio, fim, estado, justificativa, justificativa_texto
                        from evento_atividade
                        where empresa_id = :empresa and inicio >= :de and inicio < :ate
                        """ + filtro + " order by inicio")
                .param("empresa", empresaId).param("de", Jdbc.utc(de)).param("ate", Jdbc.utc(ate));
        if (colaboradores != null) {
            consulta = consulta.param("colaboradores", colaboradores);
        }
        return consulta.query((rs, i) -> new Linha(Jdbc.uuid(rs, "colaborador_id"), new Atividade.Trecho(
                        Jdbc.instante(rs, "inicio"), Jdbc.instante(rs, "fim"),
                        Atividade.Estado.valueOf(rs.getString("estado")),
                        rs.getString("justificativa") == null ? null
                                : Atividade.Justificativa.valueOf(rs.getString("justificativa")),
                        rs.getString("justificativa_texto"))))
                .list();
    }

    /** RF05: o colaborador justifica os trechos ociosos de uma ociosidade. Devolve quantos trechos mudaram. */
    public int justificar(UUID empresaId, UUID colaboradorId, Instant inicio, Instant fim,
                          Atividade.Justificativa justificativa, String texto, Instant agora) {
        return jdbc.sql("""
                        update evento_atividade
                        set justificativa = :justificativa, justificativa_texto = :texto, justificado_em = :agora
                        where empresa_id = :empresa and colaborador_id = :colaborador and estado = 'OCIOSO'
                          and inicio >= :inicio and fim <= :fim
                        """)
                .param("justificativa", justificativa.name()).param("texto", texto).param("agora", Jdbc.utc(agora))
                .param("empresa", empresaId).param("colaborador", colaboradorId)
                .param("inicio", Jdbc.utc(inicio)).param("fim", Jdbc.utc(fim))
                .update();
    }
}
