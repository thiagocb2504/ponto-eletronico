package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.AusenciaRepository;
import br.com.pontoeletronico.dominio.AusenciaRepository.Ausencia;
import br.com.pontoeletronico.dominio.AusenciaRepository.Status;
import br.com.pontoeletronico.dominio.AusenciaRepository.Tipo;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.ColaboradorRepository;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Férias, atestados, abonos e licenças. O colaborador pede; o RH ou o gestor da equipe aprova (ou lança direto).
 * Aprovada, a ausência tira a jornada prevista dos dias (sem falta) ou reduz as horas (abono parcial).
 */
@Service
public class AusenciaService {

    public record Pedido(Tipo tipo, LocalDate inicio, LocalDate fim, Integer minutos, String motivo) {
    }

    private final AusenciaRepository ausencias;
    private final ColaboradorRepository colaboradores;
    private final EquipeService equipe;
    private final FechamentoService fechamento;
    private final Clock relogio;

    public AusenciaService(AusenciaRepository ausencias, ColaboradorRepository colaboradores, EquipeService equipe,
                           FechamentoService fechamento, Clock relogio) {
        this.ausencias = ausencias;
        this.colaboradores = colaboradores;
        this.equipe = equipe;
        this.fechamento = fechamento;
        this.relogio = relogio;
    }

    @Transactional
    public Ausencia solicitar(UsuarioAutenticado eu, Pedido p) {
        UUID colaboradorId = eu.exigirColaborador();
        Colaborador c = colaboradores.findByIdAndEmpresaId(colaboradorId, eu.empresaId())
                .orElseThrow(() -> ErroApi.naoEncontrado("Colaborador"));
        validar(c, p, null);
        return ausencias.inserir(eu.empresaId(), colaboradorId, p.tipo(), p.inicio(), p.fim(), p.minutos(),
                p.motivo().trim(), Status.PENDENTE, eu.usuarioId(), relogio.instant(), null);
    }

    /** RH ou gestor lança já aprovada (ex.: férias combinadas, atestado entregue em papel). */
    @Transactional
    public Ausencia lancar(UsuarioAutenticado eu, UUID colaboradorId, Pedido p) {
        Colaborador c = equipe.exigir(eu, colaboradorId);
        if (c.getId().equals(eu.colaboradorId())) {
            throw ErroApi.proibido("Ninguém aprova a própria ausência: peça ao RH");
        }
        validar(c, p, null);
        return ausencias.inserir(eu.empresaId(), colaboradorId, p.tipo(), p.inicio(), p.fim(), p.minutos(),
                p.motivo().trim(), Status.APROVADA, eu.usuarioId(), relogio.instant(), eu.usuarioId());
    }

    @Transactional
    public Ausencia decidir(UsuarioAutenticado eu, UUID id, boolean aprovada, String motivo) {
        Ausencia a = ausencias.buscar(eu.empresaId(), id).orElseThrow(() -> ErroApi.naoEncontrado("Ausência"));
        equipe.exigir(eu, a.colaboradorId());
        if (a.colaboradorId().equals(eu.colaboradorId())) {
            throw ErroApi.proibido("Ninguém aprova a própria ausência");
        }
        if (a.status() != Status.PENDENTE) {
            throw ErroApi.conflito("Pedido já decidido");
        }
        if (aprovada) {
            fechamento.exigirAberto(a.colaboradorId(), a.inicio(), a.fim());
        }
        ausencias.decidir(a.id(), aprovada ? Status.APROVADA : Status.RECUSADA, eu.usuarioId(), relogio.instant(), motivo);
        return ausencias.buscar(eu.empresaId(), id).orElseThrow();
    }

    /** O colaborador desiste de um pedido pendente; RH ou gestor cancela uma aprovada (mês ainda aberto). */
    @Transactional
    public Ausencia cancelar(UsuarioAutenticado eu, UUID id) {
        Ausencia a = ausencias.buscar(eu.empresaId(), id).orElseThrow(() -> ErroApi.naoEncontrado("Ausência"));
        boolean minha = a.colaboradorId().equals(eu.colaboradorId());
        if (minha && a.status() == Status.PENDENTE) {
            ausencias.decidir(a.id(), Status.CANCELADA, eu.usuarioId(), relogio.instant(), "Cancelada pelo colaborador");
        } else if (!minha && eu.perfil() != br.com.pontoeletronico.dominio.Perfil.COLABORADOR
                && (a.status() == Status.APROVADA || a.status() == Status.PENDENTE)) {
            equipe.exigir(eu, a.colaboradorId());
            fechamento.exigirAberto(a.colaboradorId(), a.inicio(), a.fim());
            ausencias.decidir(a.id(), Status.CANCELADA, eu.usuarioId(), relogio.instant(), "Cancelada");
        } else {
            throw ErroApi.conflito("Este pedido não pode mais ser cancelado");
        }
        return ausencias.buscar(eu.empresaId(), id).orElseThrow();
    }

    @Transactional(readOnly = true)
    public List<Ausencia> minhas(UsuarioAutenticado eu) {
        return ausencias.doColaborador(eu.empresaId(), eu.exigirColaborador());
    }

    @Transactional(readOnly = true)
    public List<Ausencia> daEquipe(UsuarioAutenticado eu, Status status) {
        return ausencias.porStatus(eu.empresaId(), status, equipe.idsVisiveis(eu));
    }

    @Transactional(readOnly = true)
    public List<Ausencia> doColaborador(UsuarioAutenticado eu, UUID colaboradorId) {
        equipe.exigir(eu, colaboradorId);
        return ausencias.doColaborador(eu.empresaId(), colaboradorId);
    }

    private void validar(Colaborador c, Pedido p, UUID exceto) {
        if (p.fim().isBefore(p.inicio())) {
            throw ErroApi.invalido("A data final é anterior à inicial");
        }
        if (p.inicio().plusDays(366).isBefore(p.fim())) {
            throw ErroApi.invalido("Período máximo de um ano");
        }
        if (p.minutos() != null) {
            if (p.tipo() != Tipo.ABONO || !p.inicio().equals(p.fim())) {
                throw ErroApi.invalido("Abono em horas vale para um único dia");
            }
            if (p.minutos() < 1 || p.minutos() > c.getCargaDiariaMinutos()) {
                throw ErroApi.invalido("O abono precisa ficar entre 1 minuto e a jornada do dia");
            }
        }
        if (p.inicio().isBefore(c.getDataAdmissao())) {
            throw ErroApi.invalido("O período começa antes da admissão");
        }
        if (ausencias.sobrepoe(c.getId(), p.inicio(), p.fim(), exceto)) {
            throw ErroApi.conflito("Já existe um pedido ou ausência nestes dias");
        }
        fechamento.exigirAberto(c.getId(), p.inicio(), p.fim());
    }
}
