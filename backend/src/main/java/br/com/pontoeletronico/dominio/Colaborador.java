package br.com.pontoeletronico.dominio;

import br.com.pontoeletronico.jornada.Contrato;
import br.com.pontoeletronico.jornada.Escala;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.math.BigDecimal;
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

    /** Colaborador (com perfil GESTOR) que aprova os pedidos desta pessoa. Nulo: só o RH. */
    @Column(name = "gestor_id")
    private UUID gestorId;

    /** Escala vigente hoje (o histórico fica em escala_colaborador). */
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Escala escala = Escala.PADRAO_8H_5X2;

    @Column(name = "inicio_ciclo")
    private LocalDate inicioCiclo;

    /** CPF cifrado com {@code CofreDados} (AAD = id): só para comprovante, AFD e AEJ. */
    @Column(name = "cpf_cifrado")
    private byte[] cpfCifrado;

    /** Ponto pelo celular liberado pelo RH, com a área permitida (ADR 0020). */
    @Column(name = "ponto_celular", nullable = false)
    private boolean pontoCelular;

    @Column(name = "area_latitude")
    private BigDecimal areaLatitude;

    @Column(name = "area_longitude")
    private BigDecimal areaLongitude;

    @Column(name = "area_raio_m")
    private Integer areaRaioM;

    @Column(name = "area_nome")
    private String areaNome;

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

    /** Contrato com a escala vigente hoje. Para períodos com troca de escala, use o {@code EscalaService}. */
    public Contrato contrato() {
        return escala.contrato(entradaPrevista, dataAdmissao, dataDesligamento, inicioCiclo);
    }

    /** Troca a escala vigente. Mantém as colunas de carga e dias coerentes com a escala. */
    public void definirEscala(Escala nova, LocalTime entrada, LocalDate inicioDoCiclo) {
        if (nova.porCiclo() && inicioDoCiclo == null) {
            throw new IllegalArgumentException("informe o primeiro dia de trabalho do ciclo");
        }
        this.escala = nova;
        this.entradaPrevista = entrada;
        this.inicioCiclo = nova.porCiclo() ? inicioDoCiclo : null;
        this.cargaDiariaMinutos = nova.cargaDiariaMinutos();
        this.diasTrabalho = nova.diasSemana().stream().map(d -> Integer.toString(d.getValue()))
                .reduce((a, b) -> a + "," + b).orElse("1,2,3,4,5,6,7");
    }

    public void guardarCpf(byte[] cifrado) {
        this.cpfCifrado = cifrado;
    }

    public void liberarCelular(BigDecimal latitude, BigDecimal longitude, int raioM, String nome) {
        if (raioM < 50 || raioM > 5000) {
            throw new IllegalArgumentException("raio entre 50 m e 5 km");
        }
        this.pontoCelular = true;
        this.areaLatitude = latitude;
        this.areaLongitude = longitude;
        this.areaRaioM = raioM;
        this.areaNome = nome;
    }

    public void bloquearCelular() {
        this.pontoCelular = false;
    }

    public Escala getEscala() {
        return escala;
    }

    public LocalDate getInicioCiclo() {
        return inicioCiclo;
    }

    public byte[] getCpfCifrado() {
        return cpfCifrado;
    }

    public boolean temCpf() {
        return cpfCifrado != null;
    }

    public boolean isPontoCelular() {
        return pontoCelular;
    }

    public BigDecimal getAreaLatitude() {
        return areaLatitude;
    }

    public BigDecimal getAreaLongitude() {
        return areaLongitude;
    }

    public Integer getAreaRaioM() {
        return areaRaioM;
    }

    public String getAreaNome() {
        return areaNome;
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

    public UUID getGestorId() {
        return gestorId;
    }

    public void definirGestor(UUID gestorId) {
        if (gestorId != null && gestorId.equals(id)) {
            throw new IllegalArgumentException("ninguém é gestor de si mesmo");
        }
        this.gestorId = gestorId;
    }

    /** Vigente em algum dia do período [de, ate]. */
    public boolean vigenteEntre(LocalDate de, LocalDate ate) {
        return !dataAdmissao.isAfter(ate) && (dataDesligamento == null || !dataDesligamento.isBefore(de));
    }
}
