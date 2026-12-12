package br.com.pontoeletronico.servico;

import static org.assertj.core.api.Assertions.assertThat;

import br.com.pontoeletronico.jornada.CalculadoraJornada;
import br.com.pontoeletronico.jornada.Contrato;
import br.com.pontoeletronico.jornada.Marcacao;
import br.com.pontoeletronico.jornada.Parametros;
import br.com.pontoeletronico.jornada.ResumoPeriodo;
import br.com.pontoeletronico.jornada.TipoRegistro;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Regras puras dos lembretes do RH/gestor e da formatação do CSV da folha. */
class LembretesEFolhaTest {

    static final ZoneId SP = ZoneId.of("America/Sao_Paulo");
    static final LocalDate QUA = LocalDate.of(2026, 12, 9);
    static final Contrato CONTRATO = new Contrato(480, Contrato.SEGUNDA_A_SEXTA, LocalTime.of(8, 0), LocalDate.of(2026, 1, 5), null);

    static ResumoPeriodo resumo(LocalDateTime agora, List<Marcacao> marcacoes) {
        CalculadoraJornada c = new CalculadoraJornada(Parametros.clt(), SP, Clock.fixed(agora.atZone(SP).toInstant(), SP));
        return c.calcularPeriodo(CONTRATO, QUA.minusDays(2), QUA, marcacoes);
    }

    static Marcacao m(TipoRegistro tipo, LocalDate dia, String hora) {
        return Marcacao.de(tipo, dia.atTime(LocalTime.parse(hora)).atZone(SP).toInstant());
    }

    @Test
    void semEntradaSoDepoisDaToleranciaDoHorarioPrevisto() {
        List<Marcacao> ontem = List.of(m(TipoRegistro.ENTRADA, QUA.minusDays(1), "08:00"), m(TipoRegistro.SAIDA, QUA.minusDays(1), "17:00"),
                m(TipoRegistro.ENTRADA, QUA.minusDays(2), "08:00"), m(TipoRegistro.SAIDA, QUA.minusDays(2), "17:00"));
        UUID id = UUID.randomUUID();
        assertThat(PendenciaService.doResumo(id, "Ana", resumo(QUA.atTime(8, 10), ontem), QUA, LocalTime.of(8, 10), LocalTime.of(8, 0)))
                .isEmpty();
        assertThat(PendenciaService.doResumo(id, "Ana", resumo(QUA.atTime(8, 20), ontem), QUA, LocalTime.of(8, 20), LocalTime.of(8, 0)))
                .extracting(PendenciaService.Pendencia::tipo).containsExactly(PendenciaService.Tipo.SEM_ENTRADA_HOJE);
    }

    @Test
    void esqueceuASaidaOntemViraDiaIncompleto() {
        List<Marcacao> marcacoes = List.of(m(TipoRegistro.ENTRADA, QUA.minusDays(1), "08:00"),
                m(TipoRegistro.ENTRADA, QUA.minusDays(2), "08:00"), m(TipoRegistro.SAIDA, QUA.minusDays(2), "17:00"),
                m(TipoRegistro.ENTRADA, QUA, "08:00"));
        List<PendenciaService.Pendencia> p = PendenciaService.doResumo(UUID.randomUUID(), "Ana",
                resumo(QUA.atTime(10, 0), marcacoes), QUA, LocalTime.of(10, 0), LocalTime.of(8, 0));
        assertThat(p).singleElement().satisfies(x -> {
            assertThat(x.tipo()).isEqualTo(PendenciaService.Tipo.DIA_INCOMPLETO);
            assertThat(x.data()).isEqualTo(QUA.minusDays(1));
        });
    }

    @Test
    void csvFormataHorasENeutralizaFormulas() {
        assertThat(FolhaService.hhmm(0)).isEqualTo("00:00");
        assertThat(FolhaService.hhmm(125)).isEqualTo("02:05");
        assertThat(FolhaService.hhmm(-90)).isEqualTo("-01:30");
        assertThat(FolhaService.campo("Ana; Souza")).isEqualTo("\"Ana; Souza\"");
        assertThat(FolhaService.campo("=SOMA(A1)")).isEqualTo("'=SOMA(A1)");
        assertThat(FolhaService.campo("Diz \"oi\"")).isEqualTo("\"Diz \"\"oi\"\"\"");
    }

    @Test
    void cnpjFormatado() {
        assertThat(ComprovanteService.formatarCnpj("11222333000181")).isEqualTo("11.222.333/0001-81");
    }
}
