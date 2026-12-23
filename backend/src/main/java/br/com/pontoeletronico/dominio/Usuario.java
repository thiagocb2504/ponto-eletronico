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

/** Conta de acesso ao sistema (navegador). */
@Entity
@Table(name = "usuario")
public class Usuario {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "empresa_id", nullable = false)
    private UUID empresaId;

    @Column(nullable = false)
    private String nome;

    @Column(nullable = false)
    private String email;

    /** Hash Argon2id. Nulo para quem só entra por PIN, CPF ou RG no navegador autorizado. */
    @Column(name = "senha_hash")
    private String senhaHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Perfil perfil;

    @Column(nullable = false)
    private boolean ativo = true;

    /** Quando a conta perdeu o acesso; nulo enquanto ativa. */
    @Column(name = "desativado_em")
    private Instant desativadoEm;

    protected Usuario() {
    }

    public Usuario(UUID empresaId, String nome, String email, String senhaHash, Perfil perfil) {
        this.empresaId = empresaId;
        this.nome = nome;
        this.email = email.trim().toLowerCase();
        this.senhaHash = senhaHash;
        this.perfil = perfil;
    }

    public UUID getId() {
        return id;
    }

    public UUID getEmpresaId() {
        return empresaId;
    }

    public String getNome() {
        return nome;
    }

    public String getEmail() {
        return email;
    }

    public String getSenhaHash() {
        return senhaHash;
    }

    public Perfil getPerfil() {
        return perfil;
    }

    public boolean isAtivo() {
        return ativo;
    }

    public void alterarPerfil(Perfil novo) {
        this.perfil = java.util.Objects.requireNonNull(novo);
    }

    public Instant getDesativadoEm() {
        return desativadoEm;
    }

    public void desativar(Instant agora) {
        if (ativo) {
            this.ativo = false;
            this.desativadoEm = agora;
        }
    }
}
