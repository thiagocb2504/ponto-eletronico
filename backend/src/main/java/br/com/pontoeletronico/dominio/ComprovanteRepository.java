package br.com.pontoeletronico.dominio;

import br.com.pontoeletronico.jornada.TipoRegistro;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** NSR (número sequencial de registro) por empresa e os dados do comprovante de cada marcação. */
@Repository
public class ComprovanteRepository {

    public record Dados(UUID registroId, long nsr, Instant emitidoEm, UUID empresaId, String empresaNome, String cnpj,
                        String fusoHorario, UUID colaboradorId, String colaboradorNome, String matricula,
                        TipoRegistro tipo, Instant momento, Instant recebidoEm, OrigemRegistro origem,
                        byte[] cpfCifrado, String localPrestacao, String cnoCaepf, String hash, Integer coletor,
                        Boolean offline) {
    }

    private final JdbcClient jdbc;

    public ComprovanteRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Grava o comprovante com o NSR já reservado ({@code RepRepository#proximoNsr}). */
    public void emitir(UUID registroId, UUID empresaId, long nsr) {
        jdbc.sql("insert into comprovante_registro (registro_id, empresa_id, nsr) values (:registro, :empresa, :nsr)")
                .param("registro", registroId).param("empresa", empresaId).param("nsr", nsr).update();
    }

    public Optional<Dados> buscar(UUID empresaId, UUID registroId) {
        return jdbc.sql("""
                        select r.id, c.nsr, c.emitido_em, e.id as empresa_id, e.nome as empresa_nome, e.cnpj,
                               e.fuso_horario, col.id as colaborador_id, u.nome as colaborador_nome, col.matricula,
                               r.tipo, r.momento, r.recebido_em, r.origem, col.cpf_cifrado, e.local_prestacao,
                               e.cno_caepf, m.hash, m.coletor, m.offline
                        from registro_ponto r
                        join comprovante_registro c on c.registro_id = r.id
                        left join marcacao_rep m on m.registro_id = r.id
                        join empresa e on e.id = r.empresa_id
                        join colaborador col on col.id = r.colaborador_id
                        join usuario u on u.id = col.usuario_id
                        where r.id = :registro and r.empresa_id = :empresa
                        """)
                .param("registro", registroId).param("empresa", empresaId)
                .query((rs, i) -> new Dados(Jdbc.uuid(rs, "id"), rs.getLong("nsr"), Jdbc.instante(rs, "emitido_em"),
                        Jdbc.uuid(rs, "empresa_id"), rs.getString("empresa_nome"), rs.getString("cnpj"),
                        rs.getString("fuso_horario"), Jdbc.uuid(rs, "colaborador_id"),
                        rs.getString("colaborador_nome"), rs.getString("matricula"),
                        TipoRegistro.valueOf(rs.getString("tipo")), Jdbc.instante(rs, "momento"),
                        Jdbc.instante(rs, "recebido_em"), OrigemRegistro.valueOf(rs.getString("origem")),
                        rs.getBytes("cpf_cifrado"), rs.getString("local_prestacao"), rs.getString("cno_caepf"),
                        rs.getString("hash"), Jdbc.inteiro(rs, "coletor"),
                        rs.getObject("offline") == null ? null : rs.getBoolean("offline")))
                .optional();
    }

    /** NSR de vários registros de uma vez (para o espelho). */
    public java.util.Map<UUID, Long> nsrs(java.util.Collection<UUID> registros) {
        if (registros.isEmpty()) {
            return java.util.Map.of();
        }
        java.util.Map<UUID, Long> mapa = new java.util.HashMap<>();
        jdbc.sql("select registro_id, nsr from comprovante_registro where registro_id in (:ids)")
                .param("ids", registros)
                .query((rs, i) -> mapa.put(Jdbc.uuid(rs, "registro_id"), rs.getLong("nsr"))).list();
        return mapa;
    }
}
