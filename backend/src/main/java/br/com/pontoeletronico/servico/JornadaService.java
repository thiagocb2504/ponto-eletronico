package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.ColaboradorRepository;
import br.com.pontoeletronico.dominio.RegistroPonto;
import br.com.pontoeletronico.dominio.RegistroPontoRepository;
import br.com.pontoeletronico.jornada.CalculadoraJornada;
import br.com.pontoeletronico.jornada.Marcacao;
import br.com.pontoeletronico.jornada.Parametros;
import br.com.pontoeletronico.jornada.ResumoPeriodo;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Saldo e espelho de ponto do período (RF04 para o colaborador, RF09 para o RH). */
@Service
public class JornadaService {

    private final ColaboradorRepository colaboradores;
    private final RegistroPontoRepository registros;
    private final PontoService ponto;
    private final Clock relogio;

    public JornadaService(ColaboradorRepository colaboradores, RegistroPontoRepository registros,
                          PontoService ponto, Clock relogio) {
        this.colaboradores = colaboradores;
        this.registros = registros;
        this.ponto = ponto;
        this.relogio = relogio;
    }

    @Transactional(readOnly = true)
    public ResumoPeriodo resumo(UUID empresaId, UUID colaboradorId, LocalDate de, LocalDate ate) {
        Colaborador colaborador = colaboradores.findByIdAndEmpresaId(colaboradorId, empresaId)
                .orElseThrow(() -> ErroApi.naoEncontrado("Colaborador"));
        ZoneId zona = ponto.zonaDa(empresaId);
        PontoService.Intervalo intervalo = PontoService.Intervalo.de(de, ate, zona);
        List<Marcacao> marcacoes = registros
                .marcacoesValidas(empresaId, colaboradorId, intervalo.inicio(), intervalo.fim())
                .stream().map(RegistroPonto::paraMarcacao).toList();
        CalculadoraJornada calculadora = new CalculadoraJornada(Parametros.clt(), zona, relogio);
        return calculadora.calcularPeriodo(colaborador.contrato(), de, ate, marcacoes);
    }
}
