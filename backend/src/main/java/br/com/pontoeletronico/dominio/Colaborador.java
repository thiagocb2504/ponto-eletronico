package br.com.pontoeletronico.dominio;

import br.com.pontoeletronico.jornada.Contrato;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

/** Dados de jornada de quem bate ponto. */
@Entity
@Table(name = "colaborador")
public class Colaborador {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "empresa_id", nullable = false)
    private UUID empresaId;

    @Column(name = "usuario_id", nullable = false, unique = true)
    private UUID usuarioId;

    @Column(nullable = false)
    private String matricula;

    private String cargo;

    @Column(name = "data_admissao", nullable = false)
    private LocalDate dataAdmissao;

    @Column(name = "data_desligamento")
    private LocalDate dataDesligamento;

    @Column(name = "carga_diaria_minutos", nullable = false)
    private int cargaDiariaMinutos;

    @Column(name = "dias_trabalho", nullable = false)
    private String diasTrabalho;

    @Column(name = "entrada_prevista")
    private LocalTime entradaPrevista;

    protected Colaborador() {
    }

    public Colaborador(UUID empresaId, UUID usuarioId, String matricula, String cargo, LocalDate dataAdmissao,
                       int cargaDiariaMinutos, String diasTrabalho, LocalTime entradaPrevista) {
        this.empresaId = empresaId;
        this.usuarioId = usuarioId;
        this.matricula = matricula;
        this.cargo = cargo;
        this.dataAdmissao = dataAdmissao;
        this.cargaDiariaMinutos = cargaDiariaMinutos;
        this.diasTrabalho = diasTrabalho;
        this.entradaPrevista = entradaPrevista;
    }

    public Contrato contrato() {
        return new Contrato(cargaDiariaMinutos, Contrato.diasDeTexto(diasTrabalho), entradaPrevista,
                dataAdmissao, dataDesligamento);
    }

    public boolean ativoEm(LocalDate data) {
        return dataDesligamento == null || !data.isAfter(dataDesligamento);
    }

    public void desligar(LocalDate data) {
        if (data.isBefore(dataAdmissao)) {
            throw new IllegalArgumentException("desligamento antes da admissão");
        }
        this.dataDesligamento = data;
    }

    public UUID getId() {
        return id;
    }

    public UUID getEmpresaId() {
        return empresaId;
    }

    public UUID getUsuarioId() {
        return usuarioId;
    }

    public String getMatricula() {
        return matricula;
    }

    public String getCargo() {
        return cargo;
    }

    public LocalDate getDataAdmissao() {
        return dataAdmissao;
    }

    public LocalDate getDataDesligamento() {
        return dataDesligamento;
    }

    public int getCargaDiariaMinutos() {
        return cargaDiariaMinutos;
    }

    public String getDiasTrabalho() {
        return diasTrabalho;
    }

    public LocalTime getEntradaPrevista() {
        return entradaPrevista;
    }
}
