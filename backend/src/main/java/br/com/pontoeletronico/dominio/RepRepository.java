package br.com.pontoeletronico.dominio;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Tabelas do REP-P (Portaria MTP 671/2021): NSR por empresa, marcações (tipo 7) e eventos (tipos 2, 5 e 6). */
@Repository
public class RepRepository {

    public record MarcacaoRep(long nsr, UUID registroId, UUID colaboradorId, byte[] cpfCifrado, Instant momento,
                              Instant gravadoEm, int coletor, boolean offline, String hash) {
    }

    public record EventoRep(long nsr, int tipo, Instant gravadoEm, UUID responsavelId, String razaoSocial,
                            String cnpj, String cnoCaepf, String localPrestacao, String operacao,
                            UUID colaboradorId, byte[] cpfCifrado, String nomeEmpregado, String codigoEvento) {
    }

    /** Marcação original ainda sem registro no REP-P (anterior à fase 8). */
    public record Pendente(UUID registroId, UUID colaboradorId, long nsr, Instant momento, Instant recebidoEm) {
    }

    private final JdbcClient jdbc;

    public RepRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Reserva o próximo NSR da empresa. Trava a linha do contador até o fim da transação: NSR e hash em ordem. */
    public long proximoNsr(UUID empresaId) {
        return jdbc.sql("""
                        insert into contador_nsr (empresa_id, ultimo) values (:empresa, 1)
                        on conflict (empresa_id) do update set ultimo = contador_nsr.ultimo + 1
                        returning ultimo
                        """)
                .param("empresa", empresaId).query(Long.class).single();
    }

    public Optional<String> ultimoHash(UUID empresaId) {
        return jdbc.sql("select hash from marcacao_rep where empresa_id = :empresa order by nsr desc limit 1")
                .param("empresa", empresaId).query(String.class).optional();
    }

    public Optional<String> hashAntesDe(UUID empresaId, long nsr) {
        return jdbc.sql("""
                        select hash from marcacao_rep where empresa_id = :empresa and nsr < :nsr
                        order by nsr desc limit 1
                        """)
                .param("empresa", empresaId).param("nsr", nsr).query(String.class).optional();
    }

    public void inserirMarcacao(UUID registroId, UUID empresaId, long nsr, int coletor, boolean offline,
                                Instant gravadoEm, String hash) {
        jdbc.sql("""
                        insert into marcacao_rep (registro_id, empresa_id, nsr, coletor, offline, gravado_em, hash)
                        values (:registro, :empresa, :nsr, :coletor, :offline, :gravado, :hash)
                        """)
                .param("registro", registroId).param("empresa", empresaId).param("nsr", nsr)
                .param("coletor", coletor).param("offline", offline).param("gravado", Jdbc.utc(gravadoEm))
                .param("hash", hash)
                .update();
    }

    public Optional<String> hashDoRegistro(UUID registroId) {
        return jdbc.sql("select hash from marcacao_rep where registro_id = :id")
                .param("id", registroId).query(String.class).optional();
    }

    public void inserirEmpresa(UUID empresaId, long nsr, UUID responsavel, String razao, String cnpj, String cno,
                               String local) {
        jdbc.sql("""
                        insert into evento_rep (empresa_id, nsr, tipo, responsavel_id, razao_social, cnpj, cno_caepf,
                                                local_prestacao)
                        values (:empresa, :nsr, 2, :responsavel, :razao, :cnpj, :cno, :local)
                        """)
                .param("empresa", empresaId).param("nsr", nsr).param("responsavel", responsavel)
                .param("razao", razao).param("cnpj", cnpj).param("cno", cno).param("local", local)
                .update();
    }

    public void inserirEmpregado(UUID empresaId, long nsr, UUID responsavel, char operacao, UUID colaboradorId,
                                 String nome) {
        jdbc.sql("""
                        insert into evento_rep (empresa_id, nsr, tipo, responsavel_id, operacao, colaborador_id,
                                                nome_empregado)
                        values (:empresa, :nsr, 5, :responsavel, :operacao, :colaborador, :nome)
                        """)
                .param("empresa", empresaId).param("nsr", nsr).param("responsavel", responsavel)
                .param("operacao", String.valueOf(operacao)).param("colaborador", colaboradorId)
                .param("nome", nome.length() > 52 ? nome.substring(0, 52) : nome)
                .update();
    }

    public void inserirEventoSensivel(UUID empresaId, long nsr, String codigo) {
        jdbc.sql("insert into evento_rep (empresa_id, nsr, tipo, codigo_evento) values (:empresa, :nsr, 6, :codigo)")
                .param("empresa", empresaId).param("nsr", nsr).param("codigo", codigo).update();
    }

    public boolean temEventoEmpresa(UUID empresaId) {
        return jdbc.sql("select count(*) from evento_rep where empresa_id = :empresa and tipo = 2")
                .param("empresa", empresaId).query(Long.class).single() > 0;
    }

    /** Última operação de empregado registrada para o colaborador (I, A, E), se houver. */
    public Optional<String> ultimaOperacaoEmpregado(UUID colaboradorId) {
        return jdbc.sql("""
                        select operacao from evento_rep where tipo = 5 and colaborador_id = :colaborador
                        order by nsr desc limit 1
                        """)
                .param("colaborador", colaboradorId).query(String.class).optional();
    }

    public List<MarcacaoRep> marcacoes(UUID empresaId, Instant de, Instant ate) {
        return jdbc.sql("""
                        select m.nsr, m.registro_id, r.colaborador_id, c.cpf_cifrado, r.momento, m.gravado_em,
                               m.coletor, m.offline, m.hash
                        from marcacao_rep m
                        join registro_ponto r on r.id = m.registro_id
                        join colaborador c on c.id = r.colaborador_id
                        where m.empresa_id = :empresa and m.gravado_em >= :de and m.gravado_em < :ate
                        order by m.nsr
                        """)
                .param("empresa", empresaId).param("de", Jdbc.utc(de)).param("ate", Jdbc.utc(ate))
                .query((rs, i) -> new MarcacaoRep(rs.getLong("nsr"), Jdbc.uuid(rs, "registro_id"),
                        Jdbc.uuid(rs, "colaborador_id"), rs.getBytes("cpf_cifrado"), Jdbc.instante(rs, "momento"),
                        Jdbc.instante(rs, "gravado_em"), rs.getInt("coletor"), rs.getBoolean("offline"),
                        rs.getString("hash")))
                .list();
    }

    public List<EventoRep> eventos(UUID empresaId, Instant de, Instant ate) {
        return jdbc.sql("""
                        select e.nsr, e.tipo, e.gravado_em, e.responsavel_id, e.razao_social, e.cnpj, e.cno_caepf,
                               e.local_prestacao, e.operacao, e.colaborador_id, c.cpf_cifrado, e.nome_empregado,
                               e.codigo_evento
                        from evento_rep e
                        left join colaborador c on c.id = e.colaborador_id
                        where e.empresa_id = :empresa and e.gravado_em >= :de and e.gravado_em < :ate
                        order by e.nsr
                        """)
                .param("empresa", empresaId).param("de", Jdbc.utc(de)).param("ate", Jdbc.utc(ate))
                .query((rs, i) -> new EventoRep(rs.getLong("nsr"), rs.getInt("tipo"), Jdbc.instante(rs, "gravado_em"),
                        Jdbc.uuid(rs, "responsavel_id"), rs.getString("razao_social"), rs.getString("cnpj"),
                        rs.getString("cno_caepf"), rs.getString("local_prestacao"), rs.getString("operacao"),
                        Jdbc.uuid(rs, "colaborador_id"), rs.getBytes("cpf_cifrado"), rs.getString("nome_empregado"),
                        rs.getString("codigo_evento")))
                .list();
    }

    /** Marcações originais com NSR (anteriores à fase 8) ainda sem hash: completadas em ordem de NSR. */
    public List<Pendente> pendentes(UUID empresaId) {
        return jdbc.sql("""
                        select r.id, r.colaborador_id, c.nsr, r.momento, r.recebido_em
                        from comprovante_registro c
                        join registro_ponto r on r.id = c.registro_id
                        left join marcacao_rep m on m.registro_id = r.id
                        where c.empresa_id = :empresa and r.origem <> 'RH' and m.registro_id is null
                        order by c.nsr
                        """)
                .param("empresa", empresaId)
                .query((rs, i) -> new Pendente(Jdbc.uuid(rs, "id"), Jdbc.uuid(rs, "colaborador_id"),
                        rs.getLong("nsr"), Jdbc.instante(rs, "momento"), Jdbc.instante(rs, "recebido_em")))
                .list();
    }

    /** CPF cifrado de quem é colaborador (para o CPF do responsável nos tipos 2 e 5). */
    public Optional<UUID> colaboradorDoUsuario(UUID usuarioId) {
        return jdbc.sql("select id from colaborador where usuario_id = :usuario")
                .param("usuario", usuarioId).query(UUID.class).optional();
    }
}
