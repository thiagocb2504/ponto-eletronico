package br.com.pontoeletronico.dominio;

import br.com.pontoeletronico.jornada.TipoRegistro;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * Pedido de ajuste do colaborador (RF06), decidido pelo RH (RF12).
 * INCLUSAO cria um registro novo de origem RH; DESCONSIDERACAO anula um registro sem apagá-lo.
 */
@Entity
@Table(name = "ajuste")
public class Ajuste {

    public enum Tipo { INCLUSAO, DESCONSIDERACAO }

    public enum Status { PENDENTE, APROVADO, RECUSADO }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "empresa_id", nullable = false)
    private UUID empresaId;

    @Column(name = "colaborador_id", nullable = false)
    private UUID colaboradorId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Tipo tipo;

    @Column(name = "registro_id")
    private UUID registroId;

    @Enumerated(EnumType.STRING)
    @Column(name = "novo_tipo")
    private TipoRegistro novoTipo;

    @Column(name = "novo_momento")
    private Instant novoMomento;

    @Column(nullable = false)
    private String justificativa;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status = Status.PENDENTE;

    @Column(name = "solicitado_em", nullable = false)
    private Instant solicitadoEm;

    @Column(name = "decidido_por")
    private UUID decididoPor;

    @Column(name = "decidido_em")
    private Instant decididoEm;

    @Column(name = "motivo_decisao")
    private String motivoDecisao;

    protected Ajuste() {
    }

    public static Ajuste inclusao(UUID empresaId, UUID colaboradorId, TipoRegistro tipo, Instant momento,
                                  String justificativa, Instant agora) {
        Ajuste a = base(empresaId, colaboradorId, Tipo.INCLUSAO, justificativa, agora);
        a.novoTipo = tipo;
        a.novoMomento = momento;
        return a;
    }

    public static Ajuste desconsideracao(UUID empresaId, UUID colaboradorId, UUID registroId,
                                         String justificativa, Instant agora) {
        Ajuste a = base(empresaId, colaboradorId, Tipo.DESCONSIDERACAO, justificativa, agora);
        a.registroId = registroId;
        return a;
    }

    private static Ajuste base(UUID empresaId, UUID colaboradorId, Tipo tipo, String justificativa, Instant agora) {
        Ajuste a = new Ajuste();
        a.empresaId = empresaId;
        a.colaboradorId = colaboradorId;
        a.tipo = tipo;
        a.justificativa = justificativa;
        a.solicitadoEm = agora;
        return a;
    }

    public void decidir(boolean aprovado, UUID rhUsuarioId, String motivo, Instant agora) {
        if (status != Status.PENDENTE) {
            throw new IllegalStateException("ajuste já decidido");
        }
        this.status = aprovado ? Status.APROVADO : Status.RECUSADO;
        this.decididoPor = rhUsuarioId;
        this.decididoEm = agora;
        this.motivoDecisao = motivo;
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

    public Tipo getTipo() {
        return tipo;
    }

    public UUID getRegistroId() {
        return registroId;
    }

    public TipoRegistro getNovoTipo() {
        return novoTipo;
    }

    public Instant getNovoMomento() {
        return novoMomento;
    }

    public String getJustificativa() {
        return justificativa;
    }

    public Status getStatus() {
        return status;
    }

    public Instant getSolicitadoEm() {
        return solicitadoEm;
    }

    public UUID getDecididoPor() {
        return decididoPor;
    }

    public Instant getDecididoEm() {
        return decididoEm;
    }

    public String getMotivoDecisao() {
        return motivoDecisao;
    }
}
