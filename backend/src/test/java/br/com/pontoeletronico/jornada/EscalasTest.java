package br.com.pontoeletronico.jornada;

import static br.com.pontoeletronico.jornada.CalculadoraJornadaTest.SEG;
import static br.com.pontoeletronico.jornada.CalculadoraJornadaTest.SP;
import static br.com.pontoeletronico.jornada.CalculadoraJornadaTest.calculadora;
import static br.com.pontoeletronico.jornada.CalculadoraJornadaTest.calculadoraEm;
import static br.com.pontoeletronico.jornada.CalculadoraJornadaTest.m;
import static br.com.pontoeletronico.jornada.TipoRegistro.ALMOCO_FIM;
import static br.com.pontoeletronico.jornada.TipoRegistro.ALMOCO_INICIO;
import static br.com.pontoeletronico.jornada.TipoRegistro.ENTRADA;
import static br.com.pontoeletronico.jornada.TipoRegistro.SAIDA;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

/** Escalas por colaborador e hora noturna (ADR 0018, fase 8). Semana de 07/12/2026 a 13/12/2026. */
class EscalasTest {

    static final LocalDate ADMISSAO = LocalDate.of(2026, 1, 5);
    static final LocalDate SAB = SEG.plusDays(5);
    static final LocalDate DOM = SEG.plusDays(6);

    @Nested
    @DisplayName("Dias de trabalho de cada escala")
    class DiasDeTrabalho {

        @Test
        void seisPorUmTrabalhaNoSabadoComSeteHorasEVinte() {
            Contrato c = Escala.SEIS_POR_UM.contrato(null, ADMISSAO, null, null);
            assertThat(c.diaDeTrabalho(SAB)).isTrue();
            assertThat(c.diaDeTrabalho(DOM)).isFalse();
            assertThat(c.cargaDiariaMinutos()).isEqualTo(440);
            assertThat(c.entradaPrevista()).isEqualTo(LocalTime.of(8, 0));
        }

        @Test
        void dozePorTrintaESeisAlternaAPartirDoInicioDoCiclo() {
            Contrato c = Escala.DOZE_POR_TRINTA_E_SEIS.contrato(null, ADMISSAO, null, SEG);
            assertThat(c.diaDeTrabalho(SEG)).isTrue();
            assertThat(c.diaDeTrabalho(SEG.plusDays(1))).isFalse();
            assertThat(c.diaDeTrabalho(SEG.plusDays(2))).isTrue();
            assertThat(c.diaDeTrabalho(SEG.minusDays(1))).isFalse();
            assertThat(c.diaDeTrabalho(SEG.minusDays(2))).isTrue();
            assertThat(c.diaDeTrabalho(DOM)).isTrue(); // 6 dias depois: posição par do ciclo
        }

        @Test
        void dozePorTrintaESeisExigeInicioDoCiclo() {
            assertThatThrownBy(() -> Escala.DOZE_POR_TRINTA_E_SEIS.contrato(null, ADMISSAO, null, null))
                    .isInstanceOf(IllegalArgumentException.class);
        }

        @Test
        void plantaoDeDozeHorasNoDomingoNaoEhTrabalhoEmFolga() {
            Contrato c = Escala.DOZE_POR_TRINTA_E_SEIS.contrato(null, ADMISSAO, null, SEG);
            JornadaDia dia = calculadora().calcularDia(c, DOM,
                    List.of(m(ENTRADA, DOM, "07:00"), m(SAIDA, DOM, "19:00")));
            assertThat(dia.previstoMin()).isEqualTo(720);
            assertThat(dia.saldoMin()).isZero();
            assertThat(dia.ocorrencias()).doesNotContain(Ocorrencia.TRABALHO_EM_DIA_SEM_JORNADA, Ocorrencia.ATRASO);
        }

        @Test
        void meioPeriodoDeQuatroHorasSemIntervalo() {
            Contrato c = Escala.MEIO_PERIODO_4H.contrato(LocalTime.of(13, 0), ADMISSAO, null, null);
            JornadaDia dia = calculadora().calcularDia(c, SEG, List.of(m(ENTRADA, SEG, "13:00"), m(SAIDA, SEG, "17:00")));
            assertThat(dia.saldoMin()).isZero();
            assertThat(dia.ocorrencias()).isEmpty();
        }
    }

    @Nested
    @DisplayName("Jornada noturna (CLT art. 73)")
    class Noturna {

        final Contrato noturno = Escala.NOTURNO_5X2.contrato(null, ADMISSAO, null, null);

        /** Segunda 22h até terça 6h, intervalo das 2h às 3h: 7 h de relógio = 8 h reduzidas. */
        List<Marcacao> turno() {
            LocalDate ter = SEG.plusDays(1);
            return List.of(m(ENTRADA, SEG, "22:00"), m(ALMOCO_INICIO, ter, "02:00"), m(ALMOCO_FIM, ter, "03:00"),
                    m(SAIDA, ter, "06:00"));
        }

        @Test
        void madrugadaPertenceAoDiaEmQueOTurnoComecou() {
            ResumoPeriodo r = calculadora().calcularPeriodo(noturno, SEG, SEG.plusDays(1), turno());
            JornadaDia seg = r.dias().get(0);
            assertThat(seg.trabalhadoMin()).isEqualTo(480);
            assertThat(seg.intervaloMin()).isEqualTo(60);
            assertThat(seg.saldoMin()).isZero();
            assertThat(seg.ocorrencias()).isEmpty();
            // Terça (sem marcações ainda dela) é falta; a saída de terça 6h não virou "marcação sem entrada".
            assertThat(r.dias().get(1).ocorrencias()).containsExactly(Ocorrencia.FALTA);
        }

        @Test
        void horaReduzidaEProrrogacaoDepoisDasCincoContamComoNoturnas() {
            JornadaDia seg = calculadora().calcularPeriodo(noturno, SEG, SEG, turno()).dias().get(0);
            // 22h-2h (240) + 3h-5h (120) + prorrogação 5h-6h (60) = 420 min de relógio = 480 reduzidos.
            assertThat(seg.noturnoMin()).isEqualTo(480);
        }

        @Test
        void atrasoNaEntradaDasVinteEDuas() {
            List<Marcacao> atrasado = List.of(m(ENTRADA, SEG, "22:20"), m(SAIDA, SEG.plusDays(1), "06:00"));
            JornadaDia seg = calculadora().calcularPeriodo(noturno, SEG, SEG, atrasado).dias().get(0);
            assertThat(seg.atrasoMin()).isEqualTo(20);
            assertThat(seg.ocorrencias()).contains(Ocorrencia.ATRASO);
        }

        @Test
        void turnoEmAndamentoNaMadrugadaEhParcialDoDiaAnterior() {
            CalculadoraJornada agora = calculadoraEm(LocalDateTime.of(SEG.plusDays(1), LocalTime.of(1, 0)));
            JornadaDia seg = agora.calcularDia(noturno, SEG, List.of(m(ENTRADA, SEG, "22:00")));
            assertThat(seg.parcial()).isTrue();
            assertThat(seg.ocorrencias()).doesNotContain(Ocorrencia.JORNADA_SEM_SAIDA);
        }

        @Test
        void quemTrabalhaDiurnoAteAsVinteETresGanhaUmaHoraNoturna() {
            Contrato diurno = new Contrato(480, Contrato.SEGUNDA_A_SEXTA, null, ADMISSAO, null);
            JornadaDia seg = calculadora().calcularDia(diurno, SEG,
                    List.of(m(ENTRADA, SEG, "14:00"), m(ALMOCO_INICIO, SEG, "18:00"), m(ALMOCO_FIM, SEG, "19:00"),
                            m(SAIDA, SEG, "23:00")));
            // 22h-23h = 60 min de relógio = 68 reduzidos; trabalhado 480 + 60/7 = 488.
            assertThat(seg.noturnoMin()).isEqualTo(68);
            assertThat(seg.trabalhadoMin()).isEqualTo(488);
        }

        @Test
        void resumoSomaOsMinutosNoturnosParaOAdicional() {
            ResumoPeriodo r = calculadora().calcularPeriodo(noturno, SEG, SEG, turno());
            assertThat(r.noturnoMin()).isEqualTo(480);
        }
    }

    @Nested
    @DisplayName("Troca de escala no meio do período")
    class Vigencias {

        @Test
        void cadaDiaUsaAEscalaVigente() {
            Contrato antes = Escala.PADRAO_8H_5X2.contrato(null, ADMISSAO, null, null);
            Contrato depois = Escala.SEIS_POR_UM.contrato(null, ADMISSAO, null, null);
            LocalDate troca = SEG.plusDays(3); // quinta
            ResumoPeriodo r = calculadora().calcularPeriodo(d -> d.isBefore(troca) ? antes : depois, SEG, DOM,
                    List.of(), Calendario.VAZIO);
            assertThat(r.dias().get(0).ocorrencias()).contains(Ocorrencia.FALTA);
            assertThat(r.dias().get(0).previstoMin()).isEqualTo(480);
            assertThat(r.dias().get(3).previstoMin()).isEqualTo(440);
            assertThat(r.dias().get(5).previstoMin()).isEqualTo(440); // sábado passou a ser dia de trabalho
            assertThat(r.dias().get(6).previstoMin()).isZero();
            assertThat(SP).isNotNull();
        }
    }
}
