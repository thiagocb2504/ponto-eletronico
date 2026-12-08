package br.com.pontoeletronico.dominio;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;

/** Forma de login no navegador autorizado. Nunca guarda a foto nem o valor em claro. */
@Entity
@Table(name = "credencial")
public class Credencial {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "empresa_id", nullable = false)
    private UUID empresaId;

    @Column(name = "colaborador_id", nullable = false)
    private UUID colaboradorId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TipoCredencial tipo;

    @Column(name = "valor_hash")
    private String valorHash;

    @Column(name = "template_cifrado")
    private byte[] templateCifrado;

    @Column(nullable = false)
    private boolean ativo = true;

    /** FACIAL: quando o colaborador aceitou o termo (LGPD art. 11). */
    @Column(name = "consentimento_em")
    private java.time.Instant consentimentoEm;

    /** FACIAL: quantas amostras (vetores) compõem o template. */
    @Column(name = "amostras")
    private Short amostras;

    protected Credencial() {
    }

    public static Credencial comHash(UUID empresaId, UUID colaboradorId, TipoCredencial tipo, String valorHash) {
        if (tipo == TipoCredencial.FACIAL) {
            throw new IllegalArgumentException("credencial facial usa template cifrado");
        }
        Credencial c = new Credencial();
        c.empresaId = empresaId;
        c.colaboradorId = colaboradorId;
        c.tipo = tipo;
        c.valorHash = valorHash;
        return c;
    }

    public static Credencial facial(UUID empresaId, UUID colaboradorId, byte[] templateCifrado, int amostras,
                                    java.time.Instant consentimentoEm) {
        Credencial c = new Credencial();
        c.empresaId = empresaId;
        c.colaboradorId = colaboradorId;
        c.tipo = TipoCredencial.FACIAL;
        c.templateCifrado = templateCifrado;
        c.amostras = (short) amostras;
        c.consentimentoEm = consentimentoEm;
        return c;
    }

    public byte[] getTemplateCifrado() {
        return templateCifrado;
    }

    public java.time.Instant getConsentimentoEm() {
        return consentimentoEm;
    }

    public int getAmostras() {
        return amostras == null ? 0 : amostras;
    }

    public void desativar() {
        this.ativo = false;
    }

    public UUID getId() {
        return id;
    }

    public UUID getColaboradorId() {
        return colaboradorId;
    }

    public TipoCredencial getTipo() {
        return tipo;
    }

    public String getValorHash() {
        return valorHash;
    }

    public boolean isAtivo() {
        return ativo;
    }
}
