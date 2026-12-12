package br.com.pontoeletronico.dominio;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Fechamentos mensais (banco de horas). Reabrir só muda a situação: a foto antiga fica guardada. */
@Repository
public class FechamentoRepository {

    public enum Situacao { AGUARDANDO, DE_ACORDO, CONTESTADO, REABERTO }

    public record Fechamento(UUID id, UUID empresaId, UUID colaboradorId, LocalDate competencia, int trabalhadoMin,
                             int previstoMin, int extrasMin, int extras100Min, int saldoPeriodoMin,
                             int saldoAnteriorMin, int saldoFinalMin, int faltas, int atrasos, UUID fechadoPor,
                             Instant fechadoEm, Situacao situacao, Instant respondidoEm, String contestacao,
                             UUID reabertoPor, Instant reabertoEm, String motivoReabertura) {
    }

    /** Totais calculados no momento do fechamento. */
    public record Totais(int trabalhadoMin, int previstoMin, int extrasMin, int extras100Min, int saldoPeriodoMin,
                         int saldoAnteriorMin, int saldoFinalMin, int faltas, int atrasos) {
    }

    private static final String COLUNAS = """
            id, empresa_id, colaborador_id, competencia, trabalhado_min, previsto_min, extras_min, extras_100_min,
            saldo_periodo_min, saldo_anterior_min, saldo_final_min, faltas, atrasos, fechado_por, fechado_em,
            situacao, respondido_em, contestacao, reaberto_por, reaberto_em, motivo_reabertura
            """;

    private final JdbcClient jdbc;

    public FechamentoRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private static Fechamento mapear(ResultSet rs, int linha) throws SQLException {
        return new Fechamento(Jdbc.uuid(rs, "id"), Jdbc.uuid(rs, "empresa_id"), Jdbc.uuid(rs, "colaborador_id"),
                rs.getObject("competencia", LocalDate.class), rs.getInt("trabalhado_min"), rs.getInt("previsto_min"),
                rs.getInt("extras_min"), rs.getInt("extras_100_min"), rs.getInt("saldo_periodo_min"),
                rs.getInt("saldo_anterior_min"), rs.getInt("saldo_final_min"), rs.getInt("faltas"),
                rs.getInt("atrasos"), Jdbc.uuid(rs, "fechado_por"), Jdbc.instante(rs, "fechado_em"),
                Situacao.valueOf(rs.getString("situacao")), Jdbc.instante(rs, "respondido_em"),
                rs.getString("contestacao"), Jdbc.uuid(rs, "reaberto_por"), Jdbc.instante(rs, "reaberto_em"),
                rs.getString("motivo_reabertura"));
    }

    public Fechamento inserir(UUID empresaId, UUID colaboradorId, LocalDate competencia, Totais t, UUID por,
                              Instant agora) {
        return jdbc.sql("insert into fechamento (empresa_id, colaborador_id, competencia, trabalhado_min, previsto_min,"
                        + " extras_min, extras_100_min, saldo_periodo_min, saldo_anterior_min, saldo_final_min, faltas,"
                        + " atrasos, fechado_por, fechado_em) values (:empresa, :colab, :comp, :trab, :prev, :extras,"
                        + " :extras100, :saldo, :anterior, :final, :faltas, :atrasos, :por, :agora) returning " + COLUNAS)
                .param("empresa", empresaId).param("colab", colaboradorId).param("comp", competencia)
                .param("trab", t.trabalhadoMin()).param("prev", t.previstoMin()).param("extras", t.extrasMin())
                .param("extras100", t.extras100Min()).param("saldo", t.saldoPeriodoMin())
                .param("anterior", t.saldoAnteriorMin()).param("final", t.saldoFinalMin())
                .param("faltas", t.faltas()).param("atrasos", t.atrasos()).param("por", por)
                .param("agora", Jdbc.utc(agora))
                .query(FechamentoRepository::mapear).single();
    }

    public Optional<Fechamento> buscar(UUID empresaId, UUID id) {
        return jdbc.sql("select " + COLUNAS + " from fechamento where id = :id and empresa_id = :empresa")
                .param("id", id).param("empresa", empresaId).query(FechamentoRepository::mapear).optional();
    }

    /** Fechamentos vigentes (não reabertos) da empresa numa competência. */
    public List<Fechamento> vigentes(UUID empresaId, LocalDate competencia) {
        return jdbc.sql("select " + COLUNAS + " from fechamento where empresa_id = :empresa and competencia = :comp"
                        + " and situacao <> 'REABERTO'")
                .param("empresa", empresaId).param("comp", competencia).query(FechamentoRepository::mapear).list();
    }

    public Optional<Fechamento> vigente(UUID colaboradorId, LocalDate competencia) {
        return jdbc.sql("select " + COLUNAS + " from fechamento where colaborador_id = :colab and competencia = :comp"
                        + " and situacao <> 'REABERTO'")
                .param("colab", colaboradorId).param("comp", competencia).query(FechamentoRepository::mapear).optional();
    }

    /** Último fechamento vigente antes da competência: o saldo final dele é o saldo anterior do banco de horas. */
    public Optional<Fechamento> anterior(UUID colaboradorId, LocalDate competencia) {
        return jdbc.sql("select " + COLUNAS + " from fechamento where colaborador_id = :colab and competencia < :comp"
                        + " and situacao <> 'REABERTO' order by competencia desc limit 1")
                .param("colab", colaboradorId).param("comp", competencia).query(FechamentoRepository::mapear).optional();
    }

    public boolean existeVigenteDepois(UUID colaboradorId, LocalDate competencia) {
        return jdbc.sql("select count(*) from fechamento where colaborador_id = :colab and competencia > :comp"
                        + " and situacao <> 'REABERTO'")
                .param("colab", colaboradorId).param("comp", competencia).query(Long.class).single() > 0;
    }

    /** Competências fechadas (vigentes) que tocam o período [de, ate]. */
    public List<LocalDate> competenciasFechadas(UUID colaboradorId, LocalDate de, LocalDate ate) {
        return jdbc.sql("select competencia from fechamento where colaborador_id = :colab and situacao <> 'REABERTO'"
                        + " and competencia between :de and :ate order by competencia")
                .param("colab", colaboradorId).param("de", de.withDayOfMonth(1)).param("ate", ate)
                .query(LocalDate.class).list();
    }

    public List<Fechamento> doColaborador(UUID empresaId, UUID colaboradorId) {
        return jdbc.sql("select " + COLUNAS + " from fechamento where empresa_id = :empresa and colaborador_id = :colab"
                        + " and situacao <> 'REABERTO' order by competencia desc")
                .param("empresa", empresaId).param("colab", colaboradorId).query(FechamentoRepository::mapear).list();
    }

    public void responder(UUID id, Situacao situacao, Instant em, String contestacao) {
        jdbc.sql("update fechamento set situacao = :sit, respondido_em = :em, contestacao = :contestacao where id = :id")
                .param("sit", situacao.name()).param("em", Jdbc.utc(em)).param("contestacao", contestacao)
                .param("id", id).update();
    }

    public void reabrir(UUID id, UUID por, Instant em, String motivo) {
        jdbc.sql("update fechamento set situacao = 'REABERTO', reaberto_por = :por, reaberto_em = :em,"
                        + " motivo_reabertura = :motivo where id = :id")
                .param("por", por).param("em", Jdbc.utc(em)).param("motivo", motivo).param("id", id).update();
    }
}
