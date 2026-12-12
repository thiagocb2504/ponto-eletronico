package br.com.pontoeletronico.api;

import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.ColaboradorRepository;
import br.com.pontoeletronico.dominio.Empresa;
import br.com.pontoeletronico.dominio.EscalaRepository;
import br.com.pontoeletronico.jornada.Escala;
import br.com.pontoeletronico.rep.ArquivosRepService;
import br.com.pontoeletronico.rep.Assinador;
import br.com.pontoeletronico.config.PontoProperties;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import br.com.pontoeletronico.servico.EmpresaService;
import br.com.pontoeletronico.servico.EscalaService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Configuração da empresa pelo RH (fase 8): dados do empregador, escalas, ponto pelo celular e os arquivos da
 * Portaria MTP 671/2021 (AFD e AEJ). Tudo filtrado pela empresa de quem está logado.
 */
@RestController
@RequestMapping("/api/rh")
public class ConfiguracaoRhController {

    public record EmpresaVisao(String nome, String cnpj, String localPrestacao, String cnoCaepf, String fusoHorario) {

        static EmpresaVisao de(Empresa e) {
            return new EmpresaVisao(e.getNome(), e.getCnpj(), e.getLocalPrestacao(), e.getCnoCaepf(),
                    e.getFusoHorario());
        }
    }

    public record DadosEmpresa(@Size(max = 150) String nome, @Size(max = 100) String localPrestacao,
                               @Size(max = 20) String cnoCaepf, @Size(max = 60) String fusoHorario) {
    }

    /** Situação de conformidade com a Portaria 671, para o RH ver o que falta antes de uma fiscalização. */
    public record SituacaoRep(boolean inpiInformado, String inpi, boolean certificadoConfigurado,
                              boolean localInformado, long colaboradoresSemCpf, List<String> pendencias) {
    }

    public record EscalaCatalogo(Escala escala, String descricao, int cargaDiariaMinutos, List<Integer> diasSemana,
                                 boolean porCiclo, boolean noturna, LocalTime entradaPadrao, int horasSemanais,
                                 int horasMensais) {
    }

    public record NovaEscala(@NotNull Escala escala, LocalTime entradaPrevista, LocalDate inicioCiclo,
                             LocalDate vigenteDesde) {
    }

    public record VigenciaVisao(Escala escala, String descricao, LocalTime entradaPrevista, LocalDate inicioCiclo,
                                LocalDate vigenteDesde) {
    }

    public record Celular(boolean liberado,
                          @DecimalMin("-90") @DecimalMax("90") BigDecimal latitude,
                          @DecimalMin("-180") @DecimalMax("180") BigDecimal longitude,
                          @Min(50) @Max(5000) Integer raioM,
                          @Size(max = 100) String nome) {
    }

    public record Importacao(@jakarta.validation.constraints.NotBlank @Size(max = 2_000_000) String csv, boolean gravar) {
    }

    /** Assistente de primeiros passos: cada etapa com o que já foi feito. */
    public record Etapa(String chave, String titulo, boolean feita, String detalhe) {
    }

    private final EmpresaService empresas;
    private br.com.pontoeletronico.servico.ImportacaoService importacao;
    private br.com.pontoeletronico.dominio.FeriadoRepository feriados;
    private br.com.pontoeletronico.dominio.DispositivoRepository dispositivos;
    private br.com.pontoeletronico.dominio.UsuarioRepository usuarios;

    @org.springframework.beans.factory.annotation.Autowired
    void implantacao(br.com.pontoeletronico.servico.ImportacaoService importacao,
                     br.com.pontoeletronico.dominio.FeriadoRepository feriados,
                     br.com.pontoeletronico.dominio.DispositivoRepository dispositivos,
                     br.com.pontoeletronico.dominio.UsuarioRepository usuarios) {
        this.importacao = importacao;
        this.feriados = feriados;
        this.dispositivos = dispositivos;
        this.usuarios = usuarios;
    }
    private final EscalaService escalas;
    private final ArquivosRepService arquivos;
    private final ColaboradorRepository colaboradores;
    private final PontoProperties.Rep rep;
    private final Assinador assinador;

    public ConfiguracaoRhController(EmpresaService empresas, EscalaService escalas, ArquivosRepService arquivos,
                                    ColaboradorRepository colaboradores, PontoProperties propriedades,
                                    Assinador assinador) {
        this.empresas = empresas;
        this.escalas = escalas;
        this.arquivos = arquivos;
        this.colaboradores = colaboradores;
        this.rep = propriedades.rep();
        this.assinador = assinador;
    }

    // ---- Empregador ----

    @GetMapping("/empresa")
    public EmpresaVisao empresa(UsuarioAutenticado eu) {
        return EmpresaVisao.de(empresas.buscar(eu.empresaId()));
    }

    @PutMapping("/empresa")
    public EmpresaVisao atualizarEmpresa(UsuarioAutenticado eu, @Valid @RequestBody DadosEmpresa corpo) {
        return EmpresaVisao.de(empresas.atualizar(eu.empresaId(), corpo.nome(), corpo.localPrestacao(),
                corpo.cnoCaepf(), corpo.fusoHorario(), eu.usuarioId()));
    }

    // ---- Portaria 671: AFD e AEJ ----

    @GetMapping("/rep/situacao")
    @Transactional(readOnly = true)
    public SituacaoRep situacao(UsuarioAutenticado eu) {
        Empresa e = empresas.buscar(eu.empresaId());
        long semCpf = colaboradores.findByEmpresaIdOrderByMatricula(eu.empresaId()).stream()
                .filter(c -> c.getDataDesligamento() == null && !c.temCpf()).count();
        List<String> pendencias = new java.util.ArrayList<>();
        if (rep.inpi().isBlank()) pendencias.add("Registro do programa no INPI ainda não informado (PONTO_REP_INPI)");
        if (!assinador.configurado()) pendencias.add("Certificado ICP-Brasil não configurado: AFD, AEJ e comprovantes saem sem assinatura");
        if (e.getLocalPrestacao() == null) pendencias.add("Local de prestação de serviços não informado");
        if (semCpf > 0) pendencias.add(semCpf + " colaborador(es) ativo(s) sem CPF: o AFD sai sem o CPF dessas marcações");
        return new SituacaoRep(!rep.inpi().isBlank(), rep.inpi(), assinador.configurado(),
                e.getLocalPrestacao() != null, semCpf, pendencias);
    }

    @GetMapping("/rep/afd")
    public ResponseEntity<byte[]> afd(UsuarioAutenticado eu,
                                      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        ArquivosRepService.Pacote p = arquivos.afd(eu.empresaId(), de, ate);
        return Visoes.arquivo(p.nome(), "application/zip", p.zip(), p.assinado());
    }

    @GetMapping("/rep/aej")
    public ResponseEntity<byte[]> aej(UsuarioAutenticado eu,
                                      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        ArquivosRepService.Pacote p = arquivos.aej(eu.empresaId(), de, ate);
        return Visoes.arquivo(p.nome(), "application/zip", p.zip(), p.assinado());
    }

    // ---- Implantação: planilha e primeiros passos ----

    @GetMapping("/importacao/modelo")
    public ResponseEntity<byte[]> modeloImportacao() {
        byte[] corpo = ("\uFEFF" + br.com.pontoeletronico.servico.ImportacaoService.MODELO)
                .getBytes(java.nio.charset.StandardCharsets.UTF_8);
        return Visoes.arquivo("modelo-colaboradores.csv", "text/csv; charset=utf-8", corpo, false);
    }

    /** {@code gravar=false} só simula; com {@code gravar=true} grava tudo ou nada. */
    @org.springframework.web.bind.annotation.PostMapping("/importacao/colaboradores")
    public br.com.pontoeletronico.servico.ImportacaoService.Resultado importar(UsuarioAutenticado eu,
                                                                             @Valid @RequestBody Importacao corpo) {
        return importacao.importar(eu.empresaId(), corpo.csv(), corpo.gravar());
    }

    @GetMapping("/primeiros-passos")
    @Transactional(readOnly = true)
    public List<Etapa> primeirosPassos(UsuarioAutenticado eu) {
        Empresa e = empresas.buscar(eu.empresaId());
        int ano = LocalDate.now(e.getZona()).getYear();
        var lista = colaboradores.findByEmpresaIdOrderByMatricula(eu.empresaId()).stream()
                .filter(c -> c.getDataDesligamento() == null).toList();
        long gestores = usuarios.findByEmpresaId(eu.empresaId()).stream()
                .filter(u -> u.getPerfil() == br.com.pontoeletronico.dominio.Perfil.GESTOR).count();
        long comGestor = lista.stream().filter(c -> c.getGestorId() != null).count();
        long semCpf = lista.stream().filter(c -> !c.temCpf()).count();
        long computadores = dispositivos.findByEmpresaId(eu.empresaId()).stream().filter(d -> d.isAtivo()).count();
        long feriadosLocais = feriados.entre(eu.empresaId(), LocalDate.of(ano, 1, 1), LocalDate.of(ano, 12, 31)).size();
        boolean rep = !rep().inpi().isBlank() && assinador.configurado();
        return List.of(
                new Etapa("empresa", "Dados da empresa", e.getLocalPrestacao() != null,
                        e.getLocalPrestacao() != null ? e.getLocalPrestacao() : "Falta o local de prestação de serviços"),
                new Etapa("feriados", "Feriados da cidade e do estado", feriadosLocais > 0,
                        feriadosLocais > 0 ? feriadosLocais + " cadastrado(s) em " + ano : "Os nacionais já vêm prontos"),
                new Etapa("colaboradores", "Colaboradores", lista.size() > 1,
                        lista.size() + " ativo(s)" + (semCpf > 0 ? ", " + semCpf + " sem CPF" : "")),
                new Etapa("equipes", "Gestores e equipes", gestores > 0 && comGestor > 0,
                        gestores + " gestor(es), " + comGestor + " pessoa(s) com gestor"),
                new Etapa("computadores", "Computadores autorizados", computadores > 0,
                        computadores + " autorizado(s)"),
                new Etapa("fiscalizacao", "Portaria 671 (INPI e certificado)", rep,
                        rep ? "Arquivos saem assinados" : "Falta o registro no INPI ou o certificado"));
    }

    private PontoProperties.Rep rep() {
        return rep;
    }

    // ---- Escalas (ADR 0018) ----

    @GetMapping("/escalas")
    public List<EscalaCatalogo> catalogo() {
        return Arrays.stream(Escala.values())
                .map(e -> new EscalaCatalogo(e, e.descricao(), e.cargaDiariaMinutos(),
                        e.diasSemana().stream().map(d -> d.getValue()).sorted().toList(), e.porCiclo(), e.noturna(),
                        e.entradaPadrao(), e.horasSemanais(), e.horasMensais()))
                .toList();
    }

    @GetMapping("/colaboradores/{id}/escalas")
    public List<VigenciaVisao> historico(UsuarioAutenticado eu, @PathVariable UUID id) {
        exigirColaborador(eu, id);
        return escalas.historico(eu.empresaId(), id).stream()
                .map(v -> new VigenciaVisao(v.escala(), v.escala().descricao(), v.entradaPrevista(), v.inicioCiclo(),
                        v.vigenteDesde()))
                .toList();
    }

    @PutMapping("/colaboradores/{id}/escala")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void definirEscala(UsuarioAutenticado eu, @PathVariable UUID id, @Valid @RequestBody NovaEscala corpo) {
        escalas.definir(eu.empresaId(), id, corpo.escala(), corpo.entradaPrevista(), corpo.inicioCiclo(),
                corpo.vigenteDesde(), eu.usuarioId());
    }

    // ---- Ponto pelo celular (ADR 0020) ----

    @PutMapping("/colaboradores/{id}/celular")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void celular(UsuarioAutenticado eu, @PathVariable UUID id, @Valid @RequestBody Celular corpo) {
        Colaborador c = exigirColaborador(eu, id);
        if (!corpo.liberado()) {
            c.bloquearCelular();
            return;
        }
        if (corpo.latitude() == null || corpo.longitude() == null || corpo.raioM() == null) {
            throw ErroApi.invalido("Informe o centro da área (latitude e longitude) e o raio");
        }
        c.liberarCelular(corpo.latitude(), corpo.longitude(), corpo.raioM(),
                corpo.nome() == null || corpo.nome().isBlank() ? null : corpo.nome().trim());
    }

    private Colaborador exigirColaborador(UsuarioAutenticado eu, UUID id) {
        return colaboradores.findByIdAndEmpresaId(id, eu.empresaId())
                .orElseThrow(() -> ErroApi.naoEncontrado("Colaborador"));
    }
}
