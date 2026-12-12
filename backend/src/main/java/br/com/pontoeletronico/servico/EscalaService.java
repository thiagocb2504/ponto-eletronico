package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.ColaboradorRepository;
import br.com.pontoeletronico.dominio.EscalaRepository;
import br.com.pontoeletronico.dominio.EscalaRepository.Vigencia;
import br.com.pontoeletronico.jornada.Contrato;
import br.com.pontoeletronico.jornada.Escala;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Escalas por colaborador (ADR 0018). A troca vale a partir de uma data: o cálculo de cada dia usa a escala
 * vigente naquele dia, então meses passados não mudam. Mês fechado não aceita troca retroativa.
 */
@Service
public class EscalaService {

    private final EscalaRepository escalas;
    private final ColaboradorRepository colaboradores;
    private final FechamentoService fechamentos;
    private final Clock relogio;

    /** {@code @Lazy}: o fechamento depende da jornada, que depende das escalas. */
    public EscalaService(EscalaRepository escalas, ColaboradorRepository colaboradores,
                         @org.springframework.context.annotation.Lazy FechamentoService fechamentos, Clock relogio) {
        this.escalas = escalas;
        this.colaboradores = colaboradores;
        this.fechamentos = fechamentos;
        this.relogio = relogio;
    }

    @Transactional
    public void definir(UUID empresaId, UUID colaboradorId, Escala escala, LocalTime entrada, LocalDate inicioCiclo,
                        LocalDate desde, UUID responsavel) {
        Colaborador c = colaboradores.findByIdAndEmpresaId(colaboradorId, empresaId)
                .orElseThrow(() -> ErroApi.naoEncontrado("Colaborador"));
        LocalDate inicio = desde != null ? desde : LocalDate.now(relogio);
        if (inicio.isBefore(c.getDataAdmissao())) {
            inicio = c.getDataAdmissao();
        }
        if (escala.porCiclo() && inicioCiclo == null) {
            throw ErroApi.invalido("Na escala 12x36, informe o primeiro dia de trabalho do ciclo");
        }
        LocalDate hoje = LocalDate.now(relogio);
        fechamentos.exigirAberto(colaboradorId, inicio, inicio.isAfter(hoje) ? inicio : hoje);
        if (escalas.historico(empresaId, colaboradorId).isEmpty() && inicio.isAfter(c.getDataAdmissao())) {
            // Primeira troca: guarda de onde veio, para os dias anteriores continuarem com a escala antiga.
            escalas.definir(empresaId, colaboradorId, c.getEscala(), c.getEntradaPrevista(), c.getInicioCiclo(),
                    c.getDataAdmissao(), responsavel);
        }
        escalas.definir(empresaId, colaboradorId, escala, entrada, inicioCiclo, inicio, responsavel);
        if (!inicio.isAfter(hoje)) {
            c.definirEscala(escala, entrada, inicioCiclo);
        }
    }

    @Transactional(readOnly = true)
    public List<Vigencia> historico(UUID empresaId, UUID colaboradorId) {
        return escalas.historico(empresaId, colaboradorId);
    }

    /** Contrato vigente em cada dia, a partir do histórico (sem histórico: a escala atual do cadastro). */
    @Transactional(readOnly = true)
    public Function<LocalDate, Contrato> contratos(Colaborador c) {
        return contratos(c, escalas.historico(c.getEmpresaId(), c.getId()));
    }

    static Function<LocalDate, Contrato> contratos(Colaborador c, List<Vigencia> historico) {
        Contrato atual = c.contrato();
        if (historico.isEmpty()) {
            return d -> atual;
        }
        List<Contrato> porVigencia = historico.stream()
                .map(v -> v.escala().contrato(v.entradaPrevista(), c.getDataAdmissao(), c.getDataDesligamento(),
                        v.inicioCiclo()))
                .toList();
        return d -> {
            int escolhido = 0;
            for (int i = 0; i < historico.size(); i++) {
                if (!historico.get(i).vigenteDesde().isAfter(d)) {
                    escolhido = i;
                }
            }
            return porVigencia.get(escolhido);
        };
    }

    /** Escala vigente numa data (para folha e AEJ). */
    public static Escala escalaEm(Colaborador c, List<Vigencia> historico, LocalDate data) {
        Escala e = historico.isEmpty() ? c.getEscala() : historico.get(0).escala();
        for (Vigencia v : historico) {
            if (!v.vigenteDesde().isAfter(data)) {
                e = v.escala();
            }
        }
        return e;
    }
}
