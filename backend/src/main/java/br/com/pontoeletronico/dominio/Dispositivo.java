package br.com.pontoeletronico.dominio;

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

/** Computador da empresa cujo navegador o RH autorizou a registrar ponto. Vinculado a um colaborador (ADR 0011). */
@Entity
@Table(name = "dispositivo")
public class Dispositivo {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "empresa_id", nullable = false)
    private UUID empresaId;

    @Column(name = "colaborador_id", nullable = false)
    private UUID colaboradorId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private SistemaOperacional sistema;

    @Column(nullable = false, unique = true)
    private String serial;

    /** SHA-256 (hex) do token de dispositivo. */
    @Column(name = "token_hash", nullable = false)
    private String tokenHash;

    @Column(name = "ultimo_heartbeat")
    private Instant ultimoHeartbeat;

    @Column(nullable = false)
    private boolean ativo = true;

    protected Dispositivo() {
    }

    public Dispositivo(UUID empresaId, UUID colaboradorId, SistemaOperacional sistema, String serial, String tokenHash) {
        this.empresaId = empresaId;
        this.colaboradorId = colaboradorId;
        this.sistema = sistema;
        this.serial = serial;
        this.tokenHash = tokenHash;
    }

    public void registrarHeartbeat(Instant momento) {
        this.ultimoHeartbeat = momento;
    }

    public void desativar() {
        this.ativo = false;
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

    public SistemaOperacional getSistema() {
        return sistema;
    }

    public String getSerial() {
        return serial;
    }

    public String getTokenHash() {
        return tokenHash;
    }

    public Instant getUltimoHeartbeat() {
        return ultimoHeartbeat;
    }

    public boolean isAtivo() {
        return ativo;
    }
}
