package br.com.pontoeletronico.rep;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.config.PontoProperties;
import br.com.pontoeletronico.dominio.Ajuste;
import br.com.pontoeletronico.dominio.AjusteRepository;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.ColaboradorRepository;
import br.com.pontoeletronico.dominio.Empresa;
import br.com.pontoeletronico.dominio.EmpresaRepository;
import br.com.pontoeletronico.dominio.OrigemRegistro;
import br.com.pontoeletronico.dominio.RegistroPonto;
import br.com.pontoeletronico.dominio.RepRepository;
import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import br.com.pontoeletronico.jornada.Escala;
import br.com.pontoeletronico.jornada.JornadaDia;
import br.com.pontoeletronico.jornada.ResumoPeriodo;
import br.com.pontoeletronico.jornada.TipoDia;
import br.com.pontoeletronico.jornada.TipoRegistro;
import br.com.pontoeletronico.seguranca.CofreDados;
import br.com.pontoeletronico.servico.EscalaService;
import br.com.pontoeletronico.servico.JornadaService;
import br.com.pontoeletronico.servico.PontoService;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * AFD e AEJ da empresa (Portaria MTP 671/2021), entregues num .zip com o .txt e a assinatura .p7s. Só o RH gera:
 * são os arquivos que a fiscalização pede. Ver ADR 0019 e docs/rep-p.
 */
@Service
public class ArquivosRepService {

    public record Pacote(String nome, byte[] zip, boolean assinado) {
    }

    private final EmpresaRepository empresas;
    private final ColaboradorRepository colaboradores;
    private final UsuarioRepository usuarios;
    private final RepRepository rep;
    private final RegistradorRep registrador;
    private final CofreDados cofre;
    private final PontoProperties.Rep config;
    private final Assinador assinador;
    private final PontoService ponto;
    private final AjusteRepository ajustes;
    private final JornadaService jornada;
    private final EscalaService escalas;
    private final Clock relogio;

    public ArquivosRepService(EmpresaRepository empresas, ColaboradorRepository colaboradores,
                              UsuarioRepository usuarios, RepRepository rep, RegistradorRep registrador,
                              CofreDados cofre, PontoProperties propriedades, Assinador assinador, PontoService ponto,
                              AjusteRepository ajustes, JornadaService jornada, EscalaService escalas, Clock relogio) {
        this.empresas = empresas;
        this.colaboradores = colaboradores;
        this.usuarios = usuarios;
        this.rep = rep;
        this.registrador = registrador;
        this.cofre = cofre;
        this.config = propriedades.rep();
        this.assinador = assinador;
        this.ponto = ponto;
        this.ajustes = ajustes;
        this.jornada = jornada;
        this.escalas = escalas;
        this.relogio = relogio;
    }

    @Transactional
    public Pacote afd(UUID empresaId, LocalDate de, LocalDate ate) {
        validarPeriodo(de, ate);
        Empresa empresa = empresas.findById(empresaId).orElseThrow(() -> ErroApi.naoEncontrado("Empresa"));
        registrador.completarPendentes(empresaId);
        ZoneId zona = empresa.getZona();
        Instant ini = de.atStartOfDay(zona).toInstant();
        Instant fim = ate.plusDays(1).atStartOfDay(zona).toInstant();

        Map<UUID, String> cpfResponsavel = new HashMap<>();
        Function<UUID, String> cpfDe = u -> u == null ? null
                : cpfResponsavel.computeIfAbsent(u, x -> Optional.ofNullable(registrador.cpfDoUsuario(x)).orElse(""));
        List<Afd.Registro> registros = new ArrayList<>();
        for (RepRepository.EventoRep e : rep.eventos(empresaId, ini, fim)) {
            switch (e.tipo()) {
                case 2 -> registros.add(new Afd.Empresa(e.nsr(), e.gravadoEm(), cpfDe.apply(e.responsavelId()),
                        e.cnpj(), e.cnoCaepf(), e.razaoSocial(), e.localPrestacao()));
                case 5 -> registros.add(new Afd.Empregado(e.nsr(), e.gravadoEm(), e.operacao().charAt(0),
                        cofre.decifrarCpf(e.colaboradorId(), e.cpfCifrado()), e.nomeEmpregado(),
                        cpfDe.apply(e.responsavelId())));
                case 6 -> registros.add(new Afd.EventoSensivel(e.nsr(), e.gravadoEm(), e.codigoEvento()));
                default -> { }
            }
        }
        for (RepRepository.MarcacaoRep m : rep.marcacoes(empresaId, ini, fim)) {
            registros.add(new Afd.Marcacao(m.nsr(), m.momento(), cofre.decifrarCpf(m.colaboradorId(), m.cpfCifrado()),
                    m.gravadoEm(), m.coletor(), m.offline(), m.hash()));
        }
        Afd.Cabecalho cab = new Afd.Cabecalho(empresa.getCnpj(), empresa.getCnoCaepf(), empresa.getNome(),
                config.inpi(), de, ate, relogio.instant(), config.desenvolvedorCnpj());
        String texto = Afd.gerar(cab, registros, zona);
        return empacotar(Afd.nomeArquivo(config.inpi(), empresa.getCnpj()), Leiaute.bytes(texto));
    }

    @Transactional(readOnly = true)
    public Pacote aej(UUID empresaId, LocalDate de, LocalDate ate) {
        validarPeriodo(de, ate);
        Empresa empresa = empresas.findById(empresaId).orElseThrow(() -> ErroApi.naoEncontrado("Empresa"));
        ZoneId zona = empresa.getZona();
        Map<UUID, Usuario> pessoas = usuarios.findByEmpresaId(empresaId).stream()
                .collect(Collectors.toMap(Usuario::getId, Function.identity()));
        List<Colaborador> vigentes = colaboradores.findByEmpresaIdOrderByMatricula(empresaId).stream()
                .filter(c -> c.vigenteEntre(de, ate)).toList();

        List<Aej.Vinculo> vinculos = new ArrayList<>();
        Map<String, Aej.Horario> horarios = new LinkedHashMap<>();
        List<Aej.Marcacao> marcacoes = new ArrayList<>();
        List<Aej.Ausencia> ausencias = new ArrayList<>();
        int id = 0;
        for (Colaborador c : vigentes) {
            id++;
            Usuario u = pessoas.get(c.getUsuarioId());
            vinculos.add(new Aej.Vinculo(id, cofre.decifrarCpf(c.getId(), c.getCpfCifrado()),
                    u != null ? u.getNome() : c.getMatricula()));
            var historico = escalas.historico(empresaId, c.getId());
            var contratoDoDia = escalas.contratos(c);
            ResumoPeriodo resumo = jornada.resumo(empresaId, c.getId(), de, ate);
            PontoService.Listagem lista = ponto.listar(empresaId, c.getId(), de, ate.plusDays(1));
            Map<UUID, Ajuste> ajustesPorRegistro = new HashMap<>();
            Map<UUID, Ajuste> ajustesPorId = new HashMap<>();
            for (Ajuste a : ajustes.findByEmpresaIdAndColaboradorIdOrderBySolicitadoEmDesc(empresaId, c.getId())) {
                ajustesPorId.put(a.getId(), a);
                if (a.getRegistroId() != null && a.getStatus() == Ajuste.Status.APROVADO) {
                    ajustesPorRegistro.put(a.getRegistroId(), a);
                }
            }
            Map<LocalDate, List<RegistroPonto>> porDia = new HashMap<>();
            for (RegistroPonto r : lista.registros()) {
                LocalDate local = LocalDate.ofInstant(r.getMomento(), zona);
                LocalDate dia = contratoDoDia.apply(local).diaDaMarcacao(r.getMomento(), zona);
                if (!dia.isBefore(de) && !dia.isAfter(ate)) {
                    porDia.computeIfAbsent(dia, k -> new ArrayList<>()).add(r);
                }
            }
            for (JornadaDia d : resumo.dias()) {
                Escala escala = EscalaService.escalaEm(c, historico, d.data());
                LocalTime entrada = c.getEntradaPrevista() != null ? c.getEntradaPrevista() : escala.entradaPadrao();
                String codigo = escala.name() + "-" + entrada.toString().replace(":", "");
                horarios.computeIfAbsent(codigo, k -> Aej.horarioDa(k, entrada, escala.cargaDiariaMinutos(),
                        escala.noturna(), escala.porCiclo()));
                int seq = 0;
                List<RegistroPonto> doDia = porDia.getOrDefault(d.data(), List.of()).stream()
                        .sorted(Comparator.comparing(RegistroPonto::getMomento)).toList();
                for (RegistroPonto r : doDia) {
                    boolean desconsiderada = lista.desconsiderados().contains(r.getId());
                    boolean entradaTipo = r.getTipo() == TipoRegistro.ENTRADA || r.getTipo() == TipoRegistro.ALMOCO_FIM;
                    Aej.TipoMarcacao tipo = desconsiderada ? Aej.TipoMarcacao.D
                            : entradaTipo ? Aej.TipoMarcacao.E : Aej.TipoMarcacao.S;
                    if (!desconsiderada && entradaTipo) {
                        seq++;
                    }
                    boolean incluida = r.getOrigem() == OrigemRegistro.RH;
                    String motivo = null;
                    if (desconsiderada) {
                        Ajuste a = ajustesPorRegistro.get(r.getId());
                        motivo = a != null ? a.getJustificativa() : "Desconsiderada por ajuste aprovado";
                    } else if (incluida) {
                        Ajuste a = ajustesPorId.get(r.getAjusteId());
                        motivo = a != null ? a.getJustificativa() : "Incluída por ajuste aprovado";
                    }
                    marcacoes.add(new Aej.Marcacao(id, r.getMomento(), tipo, Math.max(1, seq),
                            incluida ? Aej.Fonte.I : Aej.Fonte.O, codigo, motivo));
                }
                if (d.parcial()) {
                    continue;
                }
                if (d.falta()) {
                    ausencias.add(new Aej.Ausencia(id, 2, d.data(), null, null));
                } else if (d.tipoDia() == TipoDia.FOLGA && d.data().getDayOfWeek() == DayOfWeek.SUNDAY) {
                    ausencias.add(new Aej.Ausencia(id, 1, d.data(), null, null));
                }
                if (d.saldoMin() != 0 && !d.falta()) {
                    ausencias.add(new Aej.Ausencia(id, 3, d.data(), Math.abs(d.saldoMin()), d.saldoMin() > 0 ? 1 : 2));
                }
            }
        }
        Aej.Cabecalho cab = new Aej.Cabecalho(empresa.getCnpj(), empresa.getCnoCaepf(), empresa.getNome(), de, ate,
                relogio.instant(), config.inpi());
        Aej.Programa programa = new Aej.Programa(config.programaNome(), config.programaVersao(),
                config.desenvolvedorCnpj(), config.desenvolvedorNome(), config.desenvolvedorEmail());
        String texto = Aej.gerar(cab, vinculos, new ArrayList<>(horarios.values()), marcacoes, ausencias, programa, zona);
        return empacotar(Aej.nomeArquivo(empresa.getCnpj(), de, ate), Leiaute.bytes(texto));
    }

    private Pacote empacotar(String nome, byte[] conteudo) {
        Optional<byte[]> assinatura = assinador.assinar(conteudo);
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(saida)) {
            zip.putNextEntry(new ZipEntry(nome));
            zip.write(conteudo);
            zip.closeEntry();
            if (assinatura.isPresent()) {
                zip.putNextEntry(new ZipEntry(nome.replaceFirst("\\.txt$", "") + ".p7s"));
                zip.write(assinatura.get());
                zip.closeEntry();
            } else {
                zip.putNextEntry(new ZipEntry("LEIA-ME.txt"));
                zip.write(Leiaute.bytes("Arquivo SEM assinatura digital: configure o certificado ICP-Brasil "
                        + "(PONTO_REP_CERTIFICADO). Sem a assinatura, este arquivo nao vale para a fiscalizacao."
                        + Leiaute.FIM_DE_LINHA));
                zip.closeEntry();
            }
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        return new Pacote(nome.replaceFirst("\\.txt$", ".zip"), saida.toByteArray(), assinatura.isPresent());
    }

    private static void validarPeriodo(LocalDate de, LocalDate ate) {
        if (ate.isBefore(de)) {
            throw ErroApi.invalido("A data final é anterior à inicial");
        }
        if (de.plusDays(366).isBefore(ate)) {
            throw ErroApi.invalido("Período máximo de 366 dias");
        }
    }
}
