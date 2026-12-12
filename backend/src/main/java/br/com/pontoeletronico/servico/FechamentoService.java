package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.FechamentoRepository;
import br.com.pontoeletronico.dominio.FechamentoRepository.Fechamento;
import br.com.pontoeletronico.dominio.FechamentoRepository.Situacao;
import br.com.pontoeletronico.dominio.FechamentoRepository.Totais;
import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import br.com.pontoeletronico.jornada.CalculadoraJornada;
import br.com.pontoeletronico.jornada.FechamentoPeriodo;
import br.com.pontoeletronico.jornada.Parametros;
import br.com.pontoeletronico.jornada.ResumoPeriodo;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Fechamento do mês e banco de horas (fase 7). O RH fecha; o colaborador dá o "de acordo" ou contesta.
 * Mês fechado trava ajustes e ausências naquele mês até o RH reabrir.
 */
@Service
public class FechamentoService {

    /** Uma linha do painel de fechamento: já fechado, pronto para fechar ou com pendências. */
    public record Linha(UUID colaboradorId, String nome, String matricula, Fechamento fechamento,
                        long trabalhadoMin, long previstoMin, long saldoPeriodoMin, long saldoAnteriorMin,
                        long saldoFinalMin, int faltas, int atrasos, List<FechamentoPeriodo.Pendencia> pendencias) {
    }

    public record Resultado(UUID colaboradorId, boolean fechado, String motivo) {
    }

    private static final DateTimeFormatter MES = DateTimeFormatter.ofPattern("MMMM 'de' yyyy", Locale.forLanguageTag("pt-BR"));

    private final FechamentoRepository fechamentos;
    private final JornadaService jornada;
    private final EquipeService equipe;
    private final UsuarioRepository usuarios;
    private final PontoService ponto;
    private final Clock relogio;

    public FechamentoService(FechamentoRepository fechamentos, JornadaService jornada, EquipeService equipe,
                             UsuarioRepository usuarios, PontoService ponto, Clock relogio) {
        this.fechamentos = fechamentos;
        this.jornada = jornada;
        this.equipe = equipe;
        this.usuarios = usuarios;
        this.ponto = ponto;
        this.relogio = relogio;
    }

    @Transactional(readOnly = true)
    public List<Linha> painel(UsuarioAutenticado eu, YearMonth competencia) {
        Map<UUID, Fechamento> fechados = fechamentos.vigentes(eu.empresaId(), competencia.atDay(1)).stream()
                .collect(Collectors.toMap(Fechamento::colaboradorId, Function.identity()));
        Map<UUID, Usuario> nomes = usuarios.findByEmpresaId(eu.empresaId()).stream()
                .collect(Collectors.toMap(Usuario::getId, Function.identity()));
        List<Linha> linhas = new ArrayList<>();
        for (Colaborador c : equipe.colaboradores(eu)) {
            if (!c.vigenteEntre(competencia.atDay(1), competencia.atEndOfMonth())) {
                continue;
            }
            String nome = Optional.ofNullable(nomes.get(c.getUsuarioId())).map(Usuario::getNome).orElse("?");
            Fechamento f = fechados.get(c.getId());
            if (f != null) {
                linhas.add(new Linha(c.getId(), nome, c.getMatricula(), f, f.trabalhadoMin(), f.previstoMin(),
                        f.saldoPeriodoMin(), f.saldoAnteriorMin(), f.saldoFinalMin(), f.faltas(), f.atrasos(), List.of()));
                continue;
            }
            FechamentoPeriodo previa = previa(eu.empresaId(), c.getId(), competencia);
            ResumoPeriodo r = previa.resumo();
            linhas.add(new Linha(c.getId(), nome, c.getMatricula(), null, r.trabalhadoMin(), r.previstoMin(),
                    r.saldoMin(), previa.saldoAnteriorMin(), previa.saldoFinalMin(), r.faltas(), r.atrasos(),
                    previa.pendencias()));
        }
        linhas.sort(java.util.Comparator.comparing(Linha::nome));
        return linhas;
    }

    FechamentoPeriodo previa(UUID empresaId, UUID colaboradorId, YearMonth competencia) {
        ResumoPeriodo resumo = jornada.resumo(empresaId, colaboradorId, competencia.atDay(1), competencia.atEndOfMonth());
        long anterior = fechamentos.anterior(colaboradorId, competencia.atDay(1)).map(Fechamento::saldoFinalMin).orElse(0);
        return new CalculadoraJornada(Parametros.clt(), ponto.zonaDa(empresaId), relogio).fechar(resumo, anterior);
    }

    /** Fecha os colaboradores pedidos (ou todos os prontos, se a lista vier vazia). Quem tem pendência fica aberto. */
    @Transactional
    public List<Resultado> fechar(UsuarioAutenticado eu, YearMonth competencia, Collection<UUID> pedidos) {
        List<Resultado> resultados = new ArrayList<>();
        List<Colaborador> alvos = pedidos == null || pedidos.isEmpty()
                ? equipe.colaboradores(eu).stream()
                        .filter(c -> c.vigenteEntre(competencia.atDay(1), competencia.atEndOfMonth())).toList()
                : pedidos.stream().map(id -> equipe.exigir(eu, id)).toList();
        for (Colaborador c : alvos) {
            if (fechamentos.vigente(c.getId(), competencia.atDay(1)).isPresent()) {
                resultados.add(new Resultado(c.getId(), false, "Já fechado"));
                continue;
            }
            FechamentoPeriodo f = previa(eu.empresaId(), c.getId(), competencia);
            if (!f.fechavel()) {
                resultados.add(new Resultado(c.getId(), false, f.pendencias().get(0).motivo()));
                continue;
            }
            ResumoPeriodo r = f.resumo();
            fechamentos.inserir(eu.empresaId(), c.getId(), competencia.atDay(1), new Totais(
                    (int) r.trabalhadoMin(), (int) r.previstoMin(), (int) r.extrasMin(),
                    (int) r.adicionais().extras100Min(), (int) r.saldoMin(), (int) f.saldoAnteriorMin(),
                    (int) f.saldoFinalMin(), r.faltas(), r.atrasos()), eu.usuarioId(), relogio.instant());
            resultados.add(new Resultado(c.getId(), true, null));
        }
        return resultados;
    }

    @Transactional
    public void reabrir(UsuarioAutenticado eu, UUID fechamentoId, String motivo) {
        Fechamento f = fechamentos.buscar(eu.empresaId(), fechamentoId)
                .orElseThrow(() -> ErroApi.naoEncontrado("Fechamento"));
        equipe.exigir(eu, f.colaboradorId());
        if (f.situacao() == Situacao.REABERTO) {
            throw ErroApi.conflito("Este fechamento já foi reaberto");
        }
        if (fechamentos.existeVigenteDepois(f.colaboradorId(), f.competencia())) {
            throw ErroApi.conflito("Reabra antes os meses seguintes: o saldo deles depende deste");
        }
        fechamentos.reabrir(f.id(), eu.usuarioId(), relogio.instant(), motivo);
    }

    @Transactional(readOnly = true)
    public List<Fechamento> doColaborador(UsuarioAutenticado eu, UUID colaboradorId) {
        return fechamentos.doColaborador(eu.empresaId(), colaboradorId);
    }

    /** O colaborador confere o espelho fechado e dá o "de acordo" ou contesta com um motivo. */
    @Transactional
    public Fechamento responder(UsuarioAutenticado eu, UUID fechamentoId, boolean deAcordo, String contestacao) {
        UUID colaboradorId = eu.exigirColaborador();
        Fechamento f = fechamentos.buscar(eu.empresaId(), fechamentoId)
                .filter(x -> x.colaboradorId().equals(colaboradorId))
                .orElseThrow(() -> ErroApi.naoEncontrado("Fechamento"));
        if (f.situacao() == Situacao.REABERTO || f.situacao() == Situacao.DE_ACORDO) {
            throw ErroApi.conflito("Este fechamento não aguarda mais sua resposta");
        }
        if (!deAcordo && (contestacao == null || contestacao.isBlank())) {
            throw ErroApi.invalido("Explique o que está errado para o RH corrigir");
        }
        fechamentos.responder(f.id(), deAcordo ? Situacao.DE_ACORDO : Situacao.CONTESTADO, relogio.instant(),
                deAcordo ? null : contestacao.trim());
        return fechamentos.buscar(eu.empresaId(), f.id()).orElseThrow();
    }

    /** Ajustes e ausências não mexem em mês fechado: o RH reabre antes. */
    public void exigirAberto(UUID colaboradorId, LocalDate de, LocalDate ate) {
        List<LocalDate> fechadas = fechamentos.competenciasFechadas(colaboradorId, de, ate);
        if (!fechadas.isEmpty()) {
            throw ErroApi.conflito("O mês de " + MES.format(fechadas.get(0)) + " já foi fechado. Peça ao RH para reabrir.");
        }
    }

    /** Saldo do banco de horas no último fechamento vigente (0 se nunca fechou). */
    public long bancoDeHoras(UUID colaboradorId) {
        return fechamentos.anterior(colaboradorId, LocalDate.of(9999, 1, 1)).map(Fechamento::saldoFinalMin).orElse(0);
    }
}
