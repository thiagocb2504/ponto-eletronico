package br.com.pontoeletronico.dominio;

import br.com.pontoeletronico.jornada.Marcacao;
import br.com.pontoeletronico.jornada.TipoRegistro;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.Immutable;

/**
 * Marcação de ponto. Imutável: só é lida por JPA; a inserção é feita por
 * {@code RegistroPontoRepository#inserirSeAusente} e o banco bloqueia UPDATE/DELETE.
 */
@Entity
@Immutable
@Table(name = "registro_ponto")
public class RegistroPonto {

    @Id
    private UUID id;

    @Column(name = "empresa_id")
    private UUID empresaId;

    @Column(name = "colaborador_id")
    private UUID colaboradorId;

    @Enumerated(EnumType.STRING)
    private TipoRegistro tipo;

    private Instant momento;

    @Column(name = "recebido_em")
    private Instant recebidoEm;

    @Enumerated(EnumType.STRING)
    private OrigemRegistro origem;

    @Column(name = "dispositivo_id")
    private UUID dispositivoId;

    @Column(name = "ajuste_id")
    private UUID ajusteId;

    protected RegistroPonto() {
    }

    public Marcacao paraMarcacao() {
        return new Marcacao(id, tipo, momento);
    }

    public UUID getId() {
        return id;
    }

    public UUID getEmpresaId() {
        return empresaId;
    }

    public UUID getColaboradorId() {
        return colaboradorId;
    }

    public TipoRegistro getTipo() {
        return tipo;
    }

    public Instant getMomento() {
        return momento;
    }

    public Instant getRecebidoEm() {
        return recebidoEm;
    }

    public OrigemRegistro getOrigem() {
        return origem;
    }

    public UUID getDispositivoId() {
        return dispositivoId;
    }

    public UUID getAjusteId() {
        return ajusteId;
    }
}
