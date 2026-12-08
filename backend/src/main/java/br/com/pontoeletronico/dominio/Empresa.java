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

    public ZoneId getZona() {
        return ZoneId.of(fusoHorario);
    }
}
