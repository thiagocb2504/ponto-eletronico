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

    public AjusteService(AjusteRepository ajustes, RegistroPontoRepository registros, GravadorRegistroPonto gravador,
                         Clock relogio) {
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
        return ajustes.save(Ajuste.inclusao(eu.empresaId(), colaboradorId, tipo, momento, justificativa,
                relogio.instant()));
    }

    @Transactional
    public Ajuste solicitarDesconsideracao(UsuarioAutenticado eu, UUID registroId, String justificativa) {
        UUID colaboradorId = eu.exigirColaborador();
        registros.findById(registroId)
                .filter(r -> r.getEmpresaId().equals(eu.empresaId()) && r.getColaboradorId().equals(colaboradorId))
                .orElseThrow(() -> ErroApi.naoEncontrado("Registro"));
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

    @Transactional
    public Ajuste decidir(UsuarioAutenticado rh, UUID ajusteId, boolean aprovado, String motivo) {
        Ajuste ajuste = ajustes.findByIdAndEmpresaId(ajusteId, rh.empresaId())
                .orElseThrow(() -> ErroApi.naoEncontrado("Ajuste"));
        if (ajuste.getColaboradorId().equals(rh.colaboradorId())) {
            throw ErroApi.proibido("Ninguém aprova o próprio ajuste");
        }
        if (ajuste.getStatus() != Ajuste.Status.PENDENTE) {
            throw ErroApi.conflito("Ajuste já decidido");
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
