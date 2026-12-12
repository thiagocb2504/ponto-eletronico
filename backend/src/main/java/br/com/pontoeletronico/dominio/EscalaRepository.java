package br.com.pontoeletronico.dominio;

import br.com.pontoeletronico.jornada.Escala;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Histórico de escalas de cada colaborador: cada linha vale a partir de {@code vigenteDesde} (ADR 0018). */
@Repository
public class EscalaRepository {

    public record Vigencia(UUID id, Escala escala, LocalTime entradaPrevista, LocalDate inicioCiclo,
                           LocalDate vigenteDesde) {
    }

    private final JdbcClient jdbc;

    public EscalaRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<Vigencia> historico(UUID empresaId, UUID colaboradorId) {
        return jdbc.sql("""
                        select id, escala, entrada_prevista, inicio_ciclo, vigente_desde from escala_colaborador
                        where empresa_id = :empresa and colaborador_id = :colaborador order by vigente_desde
                        """)
                .param("empresa", empresaId).param("colaborador", colaboradorId)
                .query((rs, i) -> new Vigencia(Jdbc.uuid(rs, "id"), Escala.valueOf(rs.getString("escala")),
                        rs.getObject("entrada_prevista", LocalTime.class),
                        rs.getObject("inicio_ciclo", LocalDate.class),
                        rs.getObject("vigente_desde", LocalDate.class)))
                .list();
    }

    /** Grava (ou substitui, se já houver uma na mesma data) a escala que vale a partir de {@code desde}. */
    public void definir(UUID empresaId, UUID colaboradorId, Escala escala, LocalTime entrada, LocalDate inicioCiclo,
                        LocalDate desde, UUID responsavel) {
        jdbc.sql("""
                        insert into escala_colaborador
                            (empresa_id, colaborador_id, escala, entrada_prevista, inicio_ciclo, vigente_desde, definido_por)
                        values (:empresa, :colaborador, :escala, :entrada, :ciclo, :desde, :responsavel)
                        on conflict (colaborador_id, vigente_desde) do update
                            set escala = excluded.escala, entrada_prevista = excluded.entrada_prevista,
                                inicio_ciclo = excluded.inicio_ciclo, definido_por = excluded.definido_por,
                                definido_em = now()
                        """)
                .param("empresa", empresaId).param("colaborador", colaboradorId).param("escala", escala.name())
                .param("entrada", entrada).param("ciclo", inicioCiclo).param("desde", desde)
                .param("responsavel", responsavel)
                .update();
    }
}
