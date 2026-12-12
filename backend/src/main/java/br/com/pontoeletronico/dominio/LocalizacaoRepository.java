package br.com.pontoeletronico.dominio;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Resultado da conferência de área das marcações pelo celular (ADR 0020). Guarda só a distância até a área e a
 * precisão informada pelo aparelho: as coordenadas da pessoa nunca são gravadas.
 */
@Repository
public class LocalizacaoRepository {

    public record Conferencia(UUID registroId, UUID colaboradorId, Instant momento, int distanciaM, int precisaoM,
                              boolean dentro) {
    }

    private final JdbcClient jdbc;

    public LocalizacaoRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void inserir(UUID registroId, UUID empresaId, int distanciaM, int precisaoM, boolean dentro) {
        jdbc.sql("""
                        insert into localizacao_marcacao (registro_id, empresa_id, distancia_m, precisao_m, dentro)
                        values (:registro, :empresa, :distancia, :precisao, :dentro)
                        """)
                .param("registro", registroId).param("empresa", empresaId).param("distancia", distanciaM)
                .param("precisao", precisaoM).param("dentro", dentro)
                .update();
    }

    /** Marcações pelo celular fora da área (ou sem localização) no período. */
    public List<Conferencia> foraDaArea(UUID empresaId, Instant de, Instant ate) {
        return jdbc.sql("""
                        select l.registro_id, r.colaborador_id, r.momento, l.distancia_m, l.precisao_m, l.dentro
                        from localizacao_marcacao l join registro_ponto r on r.id = l.registro_id
                        where l.empresa_id = :empresa and not l.dentro and r.momento >= :de and r.momento < :ate
                        order by r.momento
                        """)
                .param("empresa", empresaId).param("de", Jdbc.utc(de)).param("ate", Jdbc.utc(ate))
                .query((rs, i) -> new Conferencia(Jdbc.uuid(rs, "registro_id"), Jdbc.uuid(rs, "colaborador_id"),
                        Jdbc.instante(rs, "momento"), rs.getInt("distancia_m"), rs.getInt("precisao_m"),
                        rs.getBoolean("dentro")))
                .list();
    }

    public java.util.Map<UUID, Conferencia> dosRegistros(java.util.Collection<UUID> registros) {
        if (registros.isEmpty()) {
            return java.util.Map.of();
        }
        java.util.Map<UUID, Conferencia> mapa = new java.util.HashMap<>();
        jdbc.sql("""
                        select l.registro_id, r.colaborador_id, r.momento, l.distancia_m, l.precisao_m, l.dentro
                        from localizacao_marcacao l join registro_ponto r on r.id = l.registro_id
                        where l.registro_id in (:ids)
                        """)
                .param("ids", registros)
                .query((rs, i) -> mapa.put(Jdbc.uuid(rs, "registro_id"), new Conferencia(Jdbc.uuid(rs, "registro_id"),
                        Jdbc.uuid(rs, "colaborador_id"), Jdbc.instante(rs, "momento"), rs.getInt("distancia_m"),
                        rs.getInt("precisao_m"), rs.getBoolean("dentro"))))
                .list();
        return mapa;
    }
}
