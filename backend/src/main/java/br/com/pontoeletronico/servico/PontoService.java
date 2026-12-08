package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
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
 * Marcações nunca são bloqueadas por ordem ou horário: só por serem do futuro (relógio adiantado).
 */
@Service
public class PontoService {

    /** Tolerância para diferença entre o relógio do computador e o do servidor. */
    static final Duration TOLERANCIA_RELOGIO = Duration.ofMinutes(5);
    public static final int TAMANHO_MAXIMO_LOTE = 500;

    public record NovoRegistro(UUID id, TipoRegistro tipo, Instant momento) {
    }

    public enum Situacao { CRIADO, DUPLICADO, REJEITADO }

    public record Resultado(UUID id, Situacao situacao, String motivo) {
    }

    /** Registros do período e, entre eles, os anulados por ajuste aprovado. */
    public record Listagem(List<RegistroPonto> registros, Set<UUID> desconsiderados) {
    }

    private final GravadorRegistroPonto gravador;
    private final RegistroPontoRepository registros;
    private final EmpresaRepository empresas;
    private final AjusteRepository ajustes;
    private final Clock relogio;

    public PontoService(GravadorRegistroPonto gravador, RegistroPontoRepository registros,
                        EmpresaRepository empresas, AjusteRepository ajustes, Clock relogio) {
        this.gravador = gravador;
        this.registros = registros;
        this.empresas = empresas;
        this.ajustes = ajustes;
        this.relogio = relogio;
    }

    /** Só um navegador autorizado registra ponto: garante que a marcação vem de um equipamento da empresa. */
    @Transactional
    public List<Resultado> registrar(UsuarioAutenticado eu, List<NovoRegistro> novos) {
        UUID colaboradorId = eu.exigirColaborador();
        UUID dispositivoId = eu.exigirDispositivo();
        if (novos.size() > TAMANHO_MAXIMO_LOTE) {
            throw ErroApi.invalido("Envie no máximo " + TAMANHO_MAXIMO_LOTE + " registros por vez");
        }
        Instant limite = relogio.instant().plus(TOLERANCIA_RELOGIO);
        List<Resultado> resultados = new ArrayList<>(novos.size());
        for (NovoRegistro novo : novos) {
            if (novo.momento().isAfter(limite)) {
                resultados.add(new Resultado(novo.id(), Situacao.REJEITADO,
                        "Momento no futuro: confira o relógio do computador"));
                continue;
            }
            boolean inserido = gravador.inserirSeAusente(novo.id(), eu.empresaId(), colaboradorId, novo.tipo(),
                    novo.momento(), OrigemRegistro.AGENTE, dispositivoId, null);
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

    /** Todos os registros (inclusive os desconsiderados por ajuste) entre as datas, no fuso da empresa. */
    @Transactional(readOnly = true)
    public Listagem listar(UUID empresaId, UUID colaboradorId, LocalDate de, LocalDate ate) {
        ZoneId zona = zonaDa(empresaId);
        Intervalo intervalo = Intervalo.de(de, ate, zona);
        List<RegistroPonto> lista = registros
                .findByEmpresaIdAndColaboradorIdAndMomentoGreaterThanEqualAndMomentoLessThanOrderByMomento(
                        empresaId, colaboradorId, intervalo.inicio(), intervalo.fim());
        return new Listagem(lista, ajustes.registrosDesconsiderados(empresaId, colaboradorId));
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
