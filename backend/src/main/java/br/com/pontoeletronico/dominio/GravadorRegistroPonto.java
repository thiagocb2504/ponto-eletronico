package br.com.pontoeletronico.dominio;

import br.com.pontoeletronico.jornada.TipoRegistro;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Única porta de escrita em {@code registro_ponto}. Inserção idempotente: o id vem do navegador,
 * então reenviar o mesmo evento após uma queda de rede não duplica a marcação (ADR 0005).
 */
@Component
public class GravadorRegistroPonto {

    private final JdbcClient jdbc;

    public GravadorRegistroPonto(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** @return true se inseriu; false se já existia um registro com esse id. */
    public boolean inserirSeAusente(UUID id, UUID empresaId, UUID colaboradorId, TipoRegistro tipo, Instant momento,
                                    OrigemRegistro origem, UUID dispositivoId, UUID ajusteId) {
        int linhas = jdbc.sql("""
                        insert into registro_ponto
                            (id, empresa_id, colaborador_id, tipo, momento, origem, dispositivo_id, ajuste_id)
                        values (:id, :empresaId, :colaboradorId, :tipo, :momento, :origem, :dispositivoId, :ajusteId)
                        on conflict (id) do nothing
                        """)
                .param("id", id)
                .param("empresaId", empresaId)
                .param("colaboradorId", colaboradorId)
                .param("tipo", tipo.name())
                .param("momento", OffsetDateTime.ofInstant(momento, ZoneOffset.UTC))
                .param("origem", origem.name())
                .param("dispositivoId", dispositivoId)
                .param("ajusteId", ajusteId)
                .update();
        return linhas == 1;
    }
}
