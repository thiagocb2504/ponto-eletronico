package br.com.pontoeletronico.dominio;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.ZoneId;
import java.util.UUID;

/** Tenant: base do isolamento entre clientes. */
@Entity
@Table(name = "empresa")
public class Empresa {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private String nome;

    @Column(nullable = false, unique = true)
    private String cnpj;

    @Column(name = "fuso_horario", nullable = false)
    private String fusoHorario;

    /** Local de prestação de serviços (AFD tipo 2, comprovante). */
    @Column(name = "local_prestacao")
    private String localPrestacao;

    /** CNO (12 dígitos) ou CAEPF (14 dígitos), quando existir. */
    @Column(name = "cno_caepf")
    private String cnoCaepf;

    protected Empresa() {
    }

    public Empresa(String nome, String cnpj, String fusoHorario) {
        this.nome = nome;
        this.cnpj = cnpj;
        this.fusoHorario = ZoneId.of(fusoHorario).getId();
    }

    public UUID getId() {
        return id;
    }

    public String getNome() {
        return nome;
    }

    public String getCnpj() {
        return cnpj;
    }

    public String getLocalPrestacao() {
        return localPrestacao;
    }

    public String getCnoCaepf() {
        return cnoCaepf;
    }

    public String getFusoHorario() {
        return fusoHorario;
    }

    /** Dados do empregador (assistente de configuração e RH). */
    public void atualizar(String nome, String localPrestacao, String cnoCaepf, String fusoHorario) {
        if (nome != null && !nome.isBlank()) {
            this.nome = nome.trim();
        }
        this.localPrestacao = localPrestacao == null || localPrestacao.isBlank() ? null : localPrestacao.trim();
        String cno = cnoCaepf == null ? "" : cnoCaepf.replaceAll("\\D", "");
        this.cnoCaepf = cno.isEmpty() ? null : cno;
        if (fusoHorario != null && !fusoHorario.isBlank()) {
            this.fusoHorario = ZoneId.of(fusoHorario).getId();
        }
    }

    public ZoneId getZona() {
        return ZoneId.of(fusoHorario);
    }
}
