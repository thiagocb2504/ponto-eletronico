package br.com.pontoeletronico.dominio;

import br.com.pontoeletronico.jornada.TipoDia;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Férias, atestados, abonos e licenças. */
@Repository
public class AusenciaRepository {

    public enum Tipo {
        FERIAS(TipoDia.FERIAS), ATESTADO(TipoDia.ATESTADO), ABONO(TipoDia.ABONO), LICENCA(TipoDia.LICENCA);

        private final TipoDia tipoDia;

        Tipo(TipoDia tipoDia) {
            this.tipoDia = tipoDia;
        }

        public TipoDia tipoDia() {
            return tipoDia;
        }
    }

    public enum Status { PENDENTE, APROVADA, RECUSADA, CANCELADA }

    public record Ausencia(UUID id, UUID empresaId, UUID colaboradorId, Tipo tipo, LocalDate inicio, LocalDate fim,
                           Integer minutos, String motivo, Status status, UUID solicitadoPor, Instant solicitadoEm,
                           UUID decididoPor, Instant decididoEm, String motivoDecisao) {
    }

    private static final String COLUNAS = """
            id, empresa_id, colaborador_id, tipo, inicio, fim, minutos, motivo, status, solicitado_por,
            solicitado_em, decidido_por, decidido_em, motivo_decisao
            """;

    private final JdbcClient jdbc;

    public AusenciaRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private static Ausencia mapear(ResultSet rs, int linha) throws SQLException {
        return new Ausencia(Jdbc.uuid(rs, "id"), Jdbc.uuid(rs, "empresa_id"), Jdbc.uuid(rs, "colaborador_id"),
                Tipo.valueOf(rs.getString("tipo")), rs.getObject("inicio", LocalDate.class),
                rs.getObject("fim", LocalDate.class), Jdbc.inteiro(rs, "minutos"), rs.getString("motivo"),
                Status.valueOf(rs.getString("status")), Jdbc.uuid(rs, "solicitado_por"),
                Jdbc.instante(rs, "solicitado_em"), Jdbc.uuid(rs, "decidido_por"), Jdbc.instante(rs, "decidido_em"),
                rs.getString("motivo_decisao"));
    }

    public Ausencia inserir(UUID empresaId, UUID colaboradorId, Tipo tipo, LocalDate inicio, LocalDate fim,
                            Integer minutos, String motivo, Status status, UUID solicitadoPor, Instant agora,
                            UUID decididoPor) {
        return jdbc.sql("insert into ausencia (empresa_id, colaborador_id, tipo, inicio, fim, minutos, motivo, status,"
                        + " solicitado_por, solicitado_em, decidido_por, decidido_em)"
                        + " values (:empresa, :colab, :tipo, :inicio, :fim, :minutos, :motivo, :status, :por, :agora,"
                        + " :decidido, :decididoEm) returning " + COLUNAS)
                .param("empresa", empresaId).param("colab", colaboradorId).param("tipo", tipo.name())
                .param("inicio", inicio).param("fim", fim).param("minutos", minutos).param("motivo", motivo)
                .param("status", status.name()).param("por", solicitadoPor).param("agora", Jdbc.utc(agora))
                .param("decidido", decididoPor).param("decididoEm", decididoPor == null ? null : Jdbc.utc(agora))
                .query(AusenciaRepository::mapear).single();
    }

    public Optional<Ausencia> buscar(UUID empresaId, UUID id) {
        return jdbc.sql("select " + COLUNAS + " from ausencia where id = :id and empresa_id = :empresa")
                .param("id", id).param("empresa", empresaId).query(AusenciaRepository::mapear).optional();
    }

    public List<Ausencia> doColaborador(UUID empresaId, UUID colaboradorId) {
        return jdbc.sql("select " + COLUNAS + " from ausencia where empresa_id = :empresa and colaborador_id = :colab"
                        + " order by inicio desc")
                .param("empresa", empresaId).param("colab", colaboradorId).query(AusenciaRepository::mapear).list();
    }

    /** @param colaboradores null = todos da empresa (RH); senão, só esses (equipe do gestor). */
    public List<Ausencia> porStatus(UUID empresaId, Status status, Collection<UUID> colaboradores) {
        if (colaboradores != null && colaboradores.isEmpty()) {
            return List.of();
        }
        return jdbc.sql("select " + COLUNAS + " from ausencia where empresa_id = :empresa and status = :status"
                        + (colaboradores == null ? "" : " and colaborador_id in (:colabs)")
                        + " order by inicio")
                .param("empresa", empresaId).param("status", status.name())
                .params(colaboradores == null ? java.util.Map.of() : java.util.Map.of("colabs", colaboradores))
                .query(AusenciaRepository::mapear).list();
    }

    public List<Ausencia> aprovadasEntre(UUID empresaId, UUID colaboradorId, LocalDate de, LocalDate ate) {
        return jdbc.sql("select " + COLUNAS + " from ausencia where empresa_id = :empresa and colaborador_id = :colab"
                        + " and status = 'APROVADA' and inicio <= :ate and fim >= :de order by inicio")
                .param("empresa", empresaId).param("colab", colaboradorId).param("de", de).param("ate", ate)
                .query(AusenciaRepository::mapear).list();
    }

    /** Pendentes ou aprovadas que se sobrepõem ao período (exceto a própria). */
    public boolean sobrepoe(UUID colaboradorId, LocalDate inicio, LocalDate fim, UUID exceto) {
        return jdbc.sql("select count(*) from ausencia where colaborador_id = :colab and status in ('PENDENTE', 'APROVADA')"
                        + " and inicio <= :fim and fim >= :inicio and (cast(:exceto as uuid) is null or id <> :exceto)")
                .param("colab", colaboradorId).param("inicio", inicio).param("fim", fim).param("exceto", exceto)
                .query(Long.class).single() > 0;
    }

    public void decidir(UUID id, Status status, UUID por, Instant em, String motivo) {
        jdbc.sql("update ausencia set status = :status, decidido_por = :por, decidido_em = :em, motivo_decisao = :motivo"
                        + " where id = :id")
                .param("status", status.name()).param("por", por).param("em", Jdbc.utc(em)).param("motivo", motivo)
                .param("id", id).update();
    }
}
