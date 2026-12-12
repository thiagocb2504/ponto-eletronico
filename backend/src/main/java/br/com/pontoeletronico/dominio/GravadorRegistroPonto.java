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
    private final br.com.pontoeletronico.rep.RegistradorRep rep;

    public GravadorRegistroPonto(JdbcClient jdbc, br.com.pontoeletronico.rep.RegistradorRep rep) {
        this.jdbc = jdbc;
        this.rep = rep;
    }

    public boolean inserirSeAusente(UUID id, UUID empresaId, UUID colaboradorId, TipoRegistro tipo, Instant momento,
                                    OrigemRegistro origem, UUID dispositivoId, UUID ajusteId) {
        return inserirSeAusente(id, empresaId, colaboradorId, tipo, momento, origem, dispositivoId, ajusteId, null);
    }

    /**
     * Toda marcação original ganha, na mesma transação, o NSR da empresa, o comprovante e o registro tipo 7 do AFD
     * (Portaria MTP 671/2021). Inclusão do RH (ajuste) não é marcação do REP-P e não consome NSR.
     *
     * @param offline se veio da fila off-line do navegador (null: deduz pela demora até chegar)
     * @return true se inseriu; false se já existia um registro com esse id.
     */
    public boolean inserirSeAusente(UUID id, UUID empresaId, UUID colaboradorId, TipoRegistro tipo, Instant momento,
                                    OrigemRegistro origem, UUID dispositivoId, UUID ajusteId, Boolean offline) {
        Instant recebido = jdbc.sql("""
                        insert into registro_ponto
                            (id, empresa_id, colaborador_id, tipo, momento, origem, dispositivo_id, ajuste_id)
                        values (:id, :empresaId, :colaboradorId, :tipo, :momento, :origem, :dispositivoId, :ajusteId)
                        on conflict (id) do nothing
                        returning recebido_em
                        """)
                .param("id", id)
                .param("empresaId", empresaId)
                .param("colaboradorId", colaboradorId)
                .param("tipo", tipo.name())
                .param("momento", OffsetDateTime.ofInstant(momento, ZoneOffset.UTC))
                .param("origem", origem.name())
                .param("dispositivoId", dispositivoId)
                .param("ajusteId", ajusteId)
                .query((rs, i) -> rs.getObject(1, OffsetDateTime.class).toInstant())
                .optional().orElse(null);
        if (recebido != null && origem != OrigemRegistro.RH) {
            rep.marcar(id, empresaId, colaboradorId, momento, recebido, origem, offline);
        }
        return recebido != null;
    }
}
