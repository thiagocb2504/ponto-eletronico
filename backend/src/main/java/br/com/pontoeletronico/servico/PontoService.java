package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.AjusteRepository;
import br.com.pontoeletronico.dominio.Empresa;
import br.com.pontoeletronico.dominio.EmpresaRepository;
import br.com.pontoeletronico.dominio.GravadorRegistroPonto;
import br.com.pontoeletronico.dominio.OrigemRegistro;
import br.com.pontoeletronico.dominio.RegistroPonto;
import br.com.pontoeletronico.dominio.RegistroPontoRepository;
import br.com.pontoeletronico.jornada.TipoRegistro;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Registro de ponto pelo navegador autorizado (RF02) e sincronização da fila offline (RF16).
 * Marcações nunca são bloqueadas por ordem ou horário: só por serem do futuro (relógio adiantado) ou posteriores ao
 * desligamento (ADR 0025).
 */
@Service
public class PontoService {

    /** Tolerância para diferença entre o relógio do computador e o do servidor. */
    static final Duration TOLERANCIA_RELOGIO = Duration.ofMinutes(5);
    public static final int TAMANHO_MAXIMO_LOTE = 500;

    public record Local(double latitude, double longitude, Double precisao) {
    }

    public record NovoRegistro(UUID id, TipoRegistro tipo, Instant momento, Boolean offline, Local local) {

        public NovoRegistro(UUID id, TipoRegistro tipo, Instant momento) {
            this(id, tipo, momento, null, null);
        }
    }

    public enum Situacao { CRIADO, DUPLICADO, REJEITADO }

    public record Resultado(UUID id, Situacao situacao, String motivo) {
    }

    /** Registros do período e, entre eles, os anulados por ajuste aprovado. */
    public record Listagem(List<RegistroPonto> registros, Set<UUID> desconsiderados, java.util.Map<UUID, Long> nsrs,
                           java.util.Map<UUID, br.com.pontoeletronico.dominio.LocalizacaoRepository.Conferencia> areas) {
    }

    private final GravadorRegistroPonto gravador;
    private final RegistroPontoRepository registros;
    private final EmpresaRepository empresas;
    private final AjusteRepository ajustes;
    private final Clock relogio;
    private final br.com.pontoeletronico.dominio.ComprovanteRepository comprovantes;
    private br.com.pontoeletronico.dominio.ColaboradorRepository colaboradores;
    private br.com.pontoeletronico.dominio.LocalizacaoRepository localizacoes;
    private br.com.pontoeletronico.dominio.UsuarioRepository usuarios;

    @org.springframework.beans.factory.annotation.Autowired
    void celular(br.com.pontoeletronico.dominio.ColaboradorRepository colaboradores,
                 br.com.pontoeletronico.dominio.LocalizacaoRepository localizacoes) {
        this.colaboradores = colaboradores;
        this.localizacoes = localizacoes;
    }

    @org.springframework.beans.factory.annotation.Autowired
    void contas(br.com.pontoeletronico.dominio.UsuarioRepository usuarios) {
        this.usuarios = usuarios;
    }

    public PontoService(GravadorRegistroPonto gravador, RegistroPontoRepository registros,
                        EmpresaRepository empresas, AjusteRepository ajustes, Clock relogio,
                        br.com.pontoeletronico.dominio.ComprovanteRepository comprovantes) {
        this.comprovantes = comprovantes;
        this.gravador = gravador;
        this.registros = registros;
        this.empresas = empresas;
        this.ajustes = ajustes;
        this.relogio = relogio;
    }

    /**
     * Registra no navegador autorizado (equipamento da empresa) ou, para quem o RH liberou, pelo celular com a
     * localização do momento (ADR 0020). Fora da área a marcação é aceita e sinalizada, nunca bloqueada.
     */
    @Transactional
    public List<Resultado> registrar(UsuarioAutenticado eu, List<NovoRegistro> novos) {
        UUID colaboradorId = eu.exigirColaborador();
        UUID dispositivoId = eu.dispositivoId();
        br.com.pontoeletronico.jornada.AreaPermitida area = null;
        if (dispositivoId == null) {
            Colaborador c = colaboradores.findByIdAndEmpresaId(colaboradorId, eu.empresaId())
                    .filter(Colaborador::isPontoCelular)
                    .orElseThrow(() -> ErroApi.proibido(
                            "O ponto só pode ser registrado num computador autorizado pelo RH"));
            area = new br.com.pontoeletronico.jornada.AreaPermitida(c.getAreaLatitude().doubleValue(),
                    c.getAreaLongitude().doubleValue(), c.getAreaRaioM());
        }
        OrigemRegistro origem = dispositivoId != null ? OrigemRegistro.AGENTE : OrigemRegistro.CELULAR;
        if (novos.size() > TAMANHO_MAXIMO_LOTE) {
            throw ErroApi.invalido("Envie no máximo " + TAMANHO_MAXIMO_LOTE + " registros por vez");
        }
        Instant limite = relogio.instant().plus(TOLERANCIA_RELOGIO);
        // Quem foi desligado só termina de enviar o que marcou antes (fila sem rede); depois disso não há vínculo.
        Instant encerrado = usuarios.findById(eu.usuarioId())
                .map(br.com.pontoeletronico.dominio.Usuario::getDesativadoEm).orElse(null);
        List<Resultado> resultados = new ArrayList<>(novos.size());
        for (NovoRegistro novo : novos) {
            if (novo.momento().isAfter(limite)) {
                resultados.add(new Resultado(novo.id(), Situacao.REJEITADO,
                        "Momento no futuro: confira o relógio do computador"));
                continue;
            }
            if (encerrado != null && novo.momento().isAfter(encerrado)) {
                resultados.add(new Resultado(novo.id(), Situacao.REJEITADO,
                        "Marcação feita depois do desligamento. Fale com o RH"));
                continue;
            }
            boolean inserido = gravador.inserirSeAusente(novo.id(), eu.empresaId(), colaboradorId, novo.tipo(),
                    novo.momento(), origem, dispositivoId, null, novo.offline());
            if (inserido && area != null) {
                conferirArea(novo, eu.empresaId(), area);
            }
            if (inserido) {
                resultados.add(new Resultado(novo.id(), Situacao.CRIADO, null));
            } else {
                boolean meu = registros.findById(novo.id())
                        .map(r -> r.getColaboradorId().equals(colaboradorId))
                        .orElse(false);
                resultados.add(meu
                        ? new Resultado(novo.id(), Situacao.DUPLICADO, null)
                        : new Resultado(novo.id(), Situacao.REJEITADO, "Identificador já utilizado"));
            }
        }
        return resultados;
    }

    private void conferirArea(NovoRegistro novo, UUID empresaId, br.com.pontoeletronico.jornada.AreaPermitida area) {
        if (novo.local() == null) {
            localizacoes.inserir(novo.id(), empresaId, -1, -1, false);
            return;
        }
        double precisao = novo.local().precisao() == null ? 0 : novo.local().precisao();
        int distancia = (int) Math.round(area.distanciaAte(novo.local().latitude(), novo.local().longitude()));
        localizacoes.inserir(novo.id(), empresaId, distancia, (int) Math.min(Math.round(precisao), Integer.MAX_VALUE),
                area.contem(novo.local().latitude(), novo.local().longitude(), precisao));
    }

    /** Todos os registros (inclusive os desconsiderados por ajuste) entre as datas, no fuso da empresa. */
    @Transactional(readOnly = true)
    public Listagem listar(UUID empresaId, UUID colaboradorId, LocalDate de, LocalDate ate) {
        ZoneId zona = zonaDa(empresaId);
        Intervalo intervalo = Intervalo.de(de, ate, zona);
        List<RegistroPonto> lista = registros
                .findByEmpresaIdAndColaboradorIdAndMomentoGreaterThanEqualAndMomentoLessThanOrderByMomento(
                        empresaId, colaboradorId, intervalo.inicio(), intervalo.fim());
        return new Listagem(lista, ajustes.registrosDesconsiderados(empresaId, colaboradorId),
                comprovantes.nsrs(lista.stream().map(RegistroPonto::getId).toList()),
                localizacoes.dosRegistros(lista.stream().filter(r -> r.getOrigem() == OrigemRegistro.CELULAR)
                        .map(RegistroPonto::getId).toList()));
    }

    public ZoneId zonaDa(UUID empresaId) {
        return empresas.findById(empresaId).map(Empresa::getZona)
                .orElseThrow(() -> ErroApi.naoEncontrado("Empresa"));
    }

    /** Intervalo [início do dia "de", início do dia seguinte a "ate") no fuso da empresa. */
    record Intervalo(Instant inicio, Instant fim) {

        static final int MAXIMO_DIAS = 366;

        static Intervalo de(LocalDate de, LocalDate ate, ZoneId zona) {
            if (ate.isBefore(de)) {
                throw ErroApi.invalido("A data final é anterior à inicial");
            }
            if (de.plusDays(MAXIMO_DIAS).isBefore(ate)) {
                throw ErroApi.invalido("Período máximo de " + MAXIMO_DIAS + " dias");
            }
            return new Intervalo(de.atStartOfDay(zona).toInstant(), ate.plusDays(1).atStartOfDay(zona).toInstant());
        }
    }
}
