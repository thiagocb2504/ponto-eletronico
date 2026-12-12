package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.Ajuste;
import br.com.pontoeletronico.dominio.AjusteRepository;
import br.com.pontoeletronico.dominio.GravadorRegistroPonto;
import br.com.pontoeletronico.dominio.OrigemRegistro;
import br.com.pontoeletronico.dominio.RegistroPontoRepository;
import br.com.pontoeletronico.jornada.TipoRegistro;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Ajustes de ponto: o colaborador solicita com justificativa (RF06) e o RH aprova ou recusa (RF12).
 * Nada é apagado: inclusão gera um registro novo de origem RH; desconsideração só o tira do cálculo.
 */
@Service
public class AjusteService {

    private final AjusteRepository ajustes;
    private final RegistroPontoRepository registros;
    private final GravadorRegistroPonto gravador;
    private final Clock relogio;
    private final EquipeService equipe;
    private final FechamentoService fechamento;
    private final PontoService ponto;

    public AjusteService(AjusteRepository ajustes, RegistroPontoRepository registros, GravadorRegistroPonto gravador,
                         Clock relogio, EquipeService equipe, FechamentoService fechamento, PontoService ponto) {
        this.equipe = equipe;
        this.fechamento = fechamento;
        this.ponto = ponto;
        this.ajustes = ajustes;
        this.registros = registros;
        this.gravador = gravador;
        this.relogio = relogio;
    }

    @Transactional
    public Ajuste solicitarInclusao(UsuarioAutenticado eu, TipoRegistro tipo, Instant momento, String justificativa) {
        UUID colaboradorId = eu.exigirColaborador();
        if (momento.isAfter(relogio.instant())) {
            throw ErroApi.invalido("Não é possível incluir marcação no futuro");
        }
        exigirMesAberto(eu.empresaId(), colaboradorId, momento);
        return ajustes.save(Ajuste.inclusao(eu.empresaId(), colaboradorId, tipo, momento, justificativa,
                relogio.instant()));
    }

    @Transactional
    public Ajuste solicitarDesconsideracao(UsuarioAutenticado eu, UUID registroId, String justificativa) {
        UUID colaboradorId = eu.exigirColaborador();
        var registro = registros.findById(registroId)
                .filter(r -> r.getEmpresaId().equals(eu.empresaId()) && r.getColaboradorId().equals(colaboradorId))
                .orElseThrow(() -> ErroApi.naoEncontrado("Registro"));
        exigirMesAberto(eu.empresaId(), colaboradorId, registro.getMomento());
        return ajustes.save(Ajuste.desconsideracao(eu.empresaId(), colaboradorId, registroId, justificativa,
                relogio.instant()));
    }

    @Transactional(readOnly = true)
    public List<Ajuste> doColaborador(UsuarioAutenticado eu) {
        return ajustes.findByEmpresaIdAndColaboradorIdOrderBySolicitadoEmDesc(eu.empresaId(), eu.exigirColaborador());
    }

    @Transactional(readOnly = true)
    public List<Ajuste> porStatus(UUID empresaId, Ajuste.Status status) {
        return ajustes.findByEmpresaIdAndStatusOrderBySolicitadoEm(empresaId, status);
    }

    /** RH: todos da empresa; gestor: só a equipe. */
    @Transactional(readOnly = true)
    public List<Ajuste> daEquipe(UsuarioAutenticado eu, Ajuste.Status status) {
        java.util.Set<UUID> visiveis = equipe.idsVisiveis(eu);
        return porStatus(eu.empresaId(), status).stream()
                .filter(a -> visiveis == null || visiveis.contains(a.getColaboradorId()))
                .toList();
    }

    private void exigirMesAberto(UUID empresaId, UUID colaboradorId, Instant momento) {
        java.time.LocalDate dia = java.time.LocalDate.ofInstant(momento, ponto.zonaDa(empresaId));
        fechamento.exigirAberto(colaboradorId, dia, dia);
    }

    @Transactional
    public Ajuste decidir(UsuarioAutenticado rh, UUID ajusteId, boolean aprovado, String motivo) {
        Ajuste ajuste = ajustes.findByIdAndEmpresaId(ajusteId, rh.empresaId())
                .orElseThrow(() -> ErroApi.naoEncontrado("Ajuste"));
        equipe.exigir(rh, ajuste.getColaboradorId());
        if (ajuste.getColaboradorId().equals(rh.colaboradorId())) {
            throw ErroApi.proibido("Ninguém aprova o próprio ajuste");
        }
        if (ajuste.getStatus() != Ajuste.Status.PENDENTE) {
            throw ErroApi.conflito("Ajuste já decidido");
        }
        if (aprovado) {
            Instant afetado = ajuste.getTipo() == Ajuste.Tipo.INCLUSAO ? ajuste.getNovoMomento()
                    : registros.findById(ajuste.getRegistroId()).map(r -> r.getMomento()).orElseThrow();
            exigirMesAberto(ajuste.getEmpresaId(), ajuste.getColaboradorId(), afetado);
        }
        ajuste.decidir(aprovado, rh.usuarioId(), motivo, relogio.instant());
        if (aprovado && ajuste.getTipo() == Ajuste.Tipo.INCLUSAO) {
            ajustes.flush();
            gravador.inserirSeAusente(UUID.randomUUID(), ajuste.getEmpresaId(), ajuste.getColaboradorId(),
                    ajuste.getNovoTipo(), ajuste.getNovoMomento(), OrigemRegistro.RH, null, ajuste.getId());
        }
        return ajuste;
    }
}
