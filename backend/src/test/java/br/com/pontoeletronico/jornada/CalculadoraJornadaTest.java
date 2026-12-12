package br.com.pontoeletronico.jornada;

import static br.com.pontoeletronico.jornada.TipoRegistro.ALMOCO_FIM;
import static br.com.pontoeletronico.jornada.TipoRegistro.ALMOCO_INICIO;
import static br.com.pontoeletronico.jornada.TipoRegistro.ENTRADA;
import static br.com.pontoeletronico.jornada.TipoRegistro.SAIDA;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

/**
 * Regras de jornada (RF04, RF09, fase 7). Semana de referência: segunda 07/12/2026 a domingo 13/12/2026,
 * fuso America/Sao_Paulo.
 */
class CalculadoraJornadaTest {

    static final ZoneId SP = ZoneId.of("America/Sao_Paulo");
    static final LocalDate SEG = LocalDate.of(2026, 12, 7);
    static final LocalDate TER = SEG.plusDays(1);
    static final LocalDate SEX = SEG.plusDays(4);
    static final LocalDate SAB = SEG.plusDays(5);

    static final Contrato CONTRATO_8H = new Contrato(480, Contrato.SEGUNDA_A_SEXTA, null, LocalDate.of(2026, 1, 5), null);

    /** Relógio fixo na segunda-feira seguinte (14/12), 10h: a semana de referência já terminou. */
    static CalculadoraJornada calculadora() {
        return calculadoraEm(LocalDateTime.of(2026, 12, 14, 10, 0));
    }

    static CalculadoraJornada calculadoraEm(LocalDateTime agoraLocal) {
        return new CalculadoraJornada(Parametros.clt(), SP, Clock.fixed(agoraLocal.atZone(SP).toInstant(), SP));
    }

    static Marcacao m(TipoRegistro tipo, LocalDate dia, String hora) {
        Instant momento = dia.atTime(LocalTime.parse(hora)).atZone(SP).toInstant();
        return Marcacao.de(tipo, momento);
    }

    static List<Marcacao> diaPadrao(LocalDate dia) {
        return List.of(m(ENTRADA, dia, "08:00"), m(ALMOCO_INICIO, dia, "12:00"),
                m(ALMOCO_FIM, dia, "13:00"), m(SAIDA, dia, "17:00"));
    }

    @Nested
    @DisplayName("Dia de trabalho")
    class Dia {

        @Test
        void jornadaPadraoFechaComSaldoZero() {
            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SEG, diaPadrao(SEG));

            assertThat(dia.trabalhadoMin()).isEqualTo(480);
            assertThat(dia.intervaloMin()).isEqualTo(60);
            assertThat(dia.previstoMin()).isEqualTo(480);
            assertThat(dia.saldoMin()).isZero();
            assertThat(dia.ocorrencias()).isEmpty();
            assertThat(dia.parcial()).isFalse();
        }

        @Test
        void marcacoesForaDeOrdemNaListaDaoOMesmoResultado() {
            List<Marcacao> embaralhadas = new ArrayList<>(diaPadrao(SEG));
            Collections.reverse(embaralhadas);

            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SEG, embaralhadas);

            assertThat(dia.trabalhadoMin()).isEqualTo(480);
            assertThat(dia.ocorrencias()).isEmpty();
        }

        @Test
        void saidaENovaEntradaContamComoIntervalo() {
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SEG, "08:00"), m(SAIDA, SEG, "12:00"),
                    m(ENTRADA, SEG, "13:00"), m(SAIDA, SEG, "17:00"));

            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SEG, marcacoes);

            assertThat(dia.trabalhadoMin()).isEqualTo(480);
            assertThat(dia.intervaloMin()).isEqualTo(60);
            assertThat(dia.ocorrencias()).isEmpty();
        }

        @Test
        void diaPertenceAoFusoDaEmpresaENaoAoUtc() {
            // 22:30 em São Paulo de segunda = 01:30 UTC de terça.
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SEG, "14:30"), m(SAIDA, SEG, "22:30"));

            ResumoPeriodo resumo = calculadora().calcularPeriodo(CONTRATO_8H, SEG, TER, marcacoes);

            // 480 de relógio; os 30 min depois das 22h valem 34 (hora noturna reduzida, CLT art. 73).
            assertThat(resumo.dias().get(0).trabalhadoMin()).isEqualTo(484);
            assertThat(resumo.dias().get(0).noturnoMin()).isEqualTo(34);
            assertThat(resumo.dias().get(1).trabalhadoMin()).isZero();
        }
    }

    @Nested
    @DisplayName("Intervalo intrajornada (CLT art. 71) — nunca descontado automaticamente")
    class Intervalo {

        @Test
        void semRegistroDeAlmocoNadaEDescontado() {
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SEG, "08:00"), m(SAIDA, SEG, "17:00"));

            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SEG, marcacoes);

            assertThat(dia.trabalhadoMin()).isEqualTo(540);
            assertThat(dia.intervaloMin()).isZero();
            assertThat(dia.ocorrencias()).contains(Ocorrencia.INTERVALO_INSUFICIENTE);
        }

        @Test
        void almocoDe30MinutosEmJornadaAcimaDe6hGeraAlerta() {
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SEG, "08:00"), m(ALMOCO_INICIO, SEG, "12:00"),
                    m(ALMOCO_FIM, SEG, "12:30"), m(SAIDA, SEG, "16:30"));

            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SEG, marcacoes);

            assertThat(dia.intervaloMin()).isEqualTo(30);
            assertThat(dia.ocorrencias()).containsExactly(Ocorrencia.INTERVALO_INSUFICIENTE);
        }

        @Test
        void jornadaEntre4e6hExige15Minutos() {
            Contrato meioPeriodo = new Contrato(300, Contrato.SEGUNDA_A_SEXTA, null, CONTRATO_8H.admissao(), null);
            List<Marcacao> semPausa = List.of(m(ENTRADA, SEG, "08:00"), m(SAIDA, SEG, "13:00"));
            List<Marcacao> comPausa = List.of(m(ENTRADA, SEG, "08:00"), m(ALMOCO_INICIO, SEG, "10:00"),
                    m(ALMOCO_FIM, SEG, "10:15"), m(SAIDA, SEG, "13:15"));

            assertThat(calculadora().calcularDia(meioPeriodo, SEG, semPausa).ocorrencias())
                    .contains(Ocorrencia.INTERVALO_INSUFICIENTE);
            assertThat(calculadora().calcularDia(meioPeriodo, SEG, comPausa).ocorrencias()).isEmpty();
        }

        @Test
        void jornadaDeAte4hNaoExigeIntervalo() {
            Contrato quatroHoras = new Contrato(240, Contrato.SEGUNDA_A_SEXTA, null, CONTRATO_8H.admissao(), null);
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SEG, "08:00"), m(SAIDA, SEG, "12:00"));

            assertThat(calculadora().calcularDia(quatroHoras, SEG, marcacoes).ocorrencias()).isEmpty();
        }
    }

    @Nested
    @DisplayName("Saldo e tolerância (CLT art. 58, §1º; Súmula 366 do TST)")
    class Saldo {

        @Test
        void variacaoDeAte10MinutosNoDiaNaoGeraSaldo() {
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SEG, "08:07"), m(ALMOCO_INICIO, SEG, "12:00"),
                    m(ALMOCO_FIM, SEG, "13:00"), m(SAIDA, SEG, "17:00"));

            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SEG, marcacoes);

            assertThat(dia.trabalhadoMin()).isEqualTo(473);
            assertThat(dia.saldoMin()).isZero();
        }

        @Test
        void variacaoAcimaDe10MinutosContaOTempoTodo() {
            List<Marcacao> atrasou = List.of(m(ENTRADA, SEG, "08:11"), m(ALMOCO_INICIO, SEG, "12:00"),
                    m(ALMOCO_FIM, SEG, "13:00"), m(SAIDA, SEG, "17:00"));
            List<Marcacao> ficouMais = List.of(m(ENTRADA, SEG, "08:00"), m(ALMOCO_INICIO, SEG, "12:00"),
                    m(ALMOCO_FIM, SEG, "13:00"), m(SAIDA, SEG, "17:11"));

            assertThat(calculadora().calcularDia(CONTRATO_8H, SEG, atrasou).saldoMin()).isEqualTo(-11);
            JornadaDia extra = calculadora().calcularDia(CONTRATO_8H, SEG, ficouMais);
            assertThat(extra.saldoMin()).isEqualTo(11);
            assertThat(extra.extrasMin()).isEqualTo(11);
        }

        @Test
        void extrasAcimaDe2hGeramAlerta() {
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SEG, "08:00"), m(ALMOCO_INICIO, SEG, "12:00"),
                    m(ALMOCO_FIM, SEG, "13:00"), m(SAIDA, SEG, "19:30"));

            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SEG, marcacoes);

            assertThat(dia.extrasMin()).isEqualTo(150);
            assertThat(dia.ocorrencias()).containsExactly(Ocorrencia.HORAS_EXTRAS_ACIMA_LIMITE);
        }

        @Test
        void faltaEmDiaDeTrabalhoDebitaACargaInteira() {
            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, TER, List.of());

            assertThat(dia.falta()).isTrue();
            assertThat(dia.saldoMin()).isEqualTo(-480);
        }

        @Test
        void fimDeSemanaSemMarcacaoNaoEFalta() {
            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SAB, List.of());

            assertThat(dia.falta()).isFalse();
            assertThat(dia.previstoMin()).isZero();
            assertThat(dia.saldoMin()).isZero();
        }

        @Test
        void trabalhoNoSabadoViraSaldoPositivoEAlerta() {
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SAB, "08:00"), m(SAIDA, SAB, "12:00"));

            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SAB, marcacoes);

            assertThat(dia.saldoMin()).isEqualTo(240);
            assertThat(dia.ocorrencias()).contains(Ocorrencia.TRABALHO_EM_DIA_SEM_JORNADA);
        }

        @Test
        void diasForaDoContratoNaoSaoFalta() {
            Contrato admitidoNaQuarta = new Contrato(480, Contrato.SEGUNDA_A_SEXTA, null, SEG.plusDays(2), SEG.plusDays(3));

            ResumoPeriodo resumo = calculadora().calcularPeriodo(admitidoNaQuarta, SEG, SEX, List.of());

            // Só quarta e quinta estão no contrato.
            assertThat(resumo.faltas()).isEqualTo(2);
            assertThat(resumo.saldoMin()).isEqualTo(-960);
        }
    }

    @Nested
    @DisplayName("Atraso")
    class Atraso {

        static final Contrato COM_HORARIO =
                new Contrato(480, Contrato.SEGUNDA_A_SEXTA, LocalTime.of(8, 0), CONTRATO_8H.admissao(), null);

        @Test
        void ate5MinutosNaoEAtraso() {
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SEG, "08:05"), m(ALMOCO_INICIO, SEG, "12:00"),
                    m(ALMOCO_FIM, SEG, "13:00"), m(SAIDA, SEG, "17:05"));

            JornadaDia dia = calculadora().calcularDia(COM_HORARIO, SEG, marcacoes);

            assertThat(dia.atrasoMin()).isZero();
            assertThat(dia.ocorrencias()).doesNotContain(Ocorrencia.ATRASO);
        }

        @Test
        void acimaDe5MinutosRegistraOAtrasoInteiro() {
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SEG, "08:20"), m(ALMOCO_INICIO, SEG, "12:00"),
                    m(ALMOCO_FIM, SEG, "13:00"), m(SAIDA, SEG, "17:20"));

            JornadaDia dia = calculadora().calcularDia(COM_HORARIO, SEG, marcacoes);

            assertThat(dia.atrasoMin()).isEqualTo(20);
            assertThat(dia.ocorrencias()).containsExactly(Ocorrencia.ATRASO);
            assertThat(dia.saldoMin()).isZero();
        }
    }

    @Nested
    @DisplayName("Inconsistências: o sistema aceita a marcação e sinaliza")
    class Inconsistencias {

        @Test
        void diaPassadoSemSaida() {
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SEG, "08:00"), m(ALMOCO_INICIO, SEG, "12:00"),
                    m(ALMOCO_FIM, SEG, "13:00"));

            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SEG, marcacoes);

            assertThat(dia.ocorrencias()).contains(Ocorrencia.JORNADA_SEM_SAIDA);
            assertThat(dia.temInconsistencia()).isTrue();
        }

        @Test
        void entradaDuplicadaEIgnoradaESinalizada() {
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SEG, "08:00"), m(ENTRADA, SEG, "08:01"),
                    m(ALMOCO_INICIO, SEG, "12:00"), m(ALMOCO_FIM, SEG, "13:00"), m(SAIDA, SEG, "17:00"));

            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SEG, marcacoes);

            assertThat(dia.trabalhadoMin()).isEqualTo(480);
            assertThat(dia.ocorrencias()).containsExactly(Ocorrencia.ENTRADA_DUPLICADA);
        }

        @Test
        void saidaDuranteOAlmocoNaoContaATardeESinaliza() {
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SEG, "08:00"), m(ALMOCO_INICIO, SEG, "12:00"),
                    m(SAIDA, SEG, "17:00"));

            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SEG, marcacoes);

            assertThat(dia.trabalhadoMin()).isEqualTo(240);
            assertThat(dia.ocorrencias()).contains(Ocorrencia.ALMOCO_SEM_FIM);
        }

        @Test
        void saidaSemEntrada() {
            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SEG, List.of(m(SAIDA, SEG, "17:00")));

            assertThat(dia.ocorrencias()).contains(Ocorrencia.MARCACAO_SEM_ENTRADA);
            assertThat(dia.trabalhadoMin()).isZero();
        }

        @Test
        void fimDeAlmocoSemInicio() {
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SEG, "08:00"), m(ALMOCO_FIM, SEG, "13:00"),
                    m(SAIDA, SEG, "17:00"));

            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SEG, marcacoes);

            assertThat(dia.ocorrencias()).contains(Ocorrencia.ALMOCO_SEM_INICIO);
            assertThat(dia.trabalhadoMin()).isEqualTo(540);
        }
    }

    @Nested
    @DisplayName("Dia em andamento (saldo em tempo real, RF04)")
    class Hoje {

        @Test
        void jornadaAbertaHojeEParcialENaoEntraNoSaldo() {
            CalculadoraJornada calc = calculadoraEm(SEG.atTime(15, 0));
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SEG, "08:00"), m(ALMOCO_INICIO, SEG, "12:00"),
                    m(ALMOCO_FIM, SEG, "13:00"));

            JornadaDia dia = calc.calcularDia(CONTRATO_8H, SEG, marcacoes);

            assertThat(dia.parcial()).isTrue();
            assertThat(dia.trabalhadoMin()).isEqualTo(360);
            assertThat(dia.saldoMin()).isZero();
            assertThat(dia.ocorrencias()).isEmpty();
        }

        @Test
        void hojeSemMarcacaoAindaNaoEFalta() {
            JornadaDia dia = calculadoraEm(SEG.atTime(7, 0)).calcularDia(CONTRATO_8H, SEG, List.of());

            assertThat(dia.falta()).isFalse();
            assertThat(dia.previstoMin()).isZero();
        }

        @Test
        void diaFuturoNaoTemPrevisto() {
            JornadaDia dia = calculadoraEm(SEG.atTime(7, 0)).calcularDia(CONTRATO_8H, TER, List.of());

            assertThat(dia.previstoMin()).isZero();
            assertThat(dia.ocorrencias()).isEmpty();
        }
    }

    @Nested
    @DisplayName("Período e fechamento")
    class Periodo {

        @Test
        void semanaComUmaFaltaFechaComSaldoNegativo() {
            List<Marcacao> marcacoes = new ArrayList<>();
            for (LocalDate d = SEG; !d.isAfter(SEX); d = d.plusDays(1)) {
                if (!d.equals(TER)) {
                    marcacoes.addAll(diaPadrao(d));
                }
            }

            ResumoPeriodo resumo = calculadora().calcularPeriodo(CONTRATO_8H, SEG, SEG.plusDays(6), marcacoes);

            assertThat(resumo.dias()).hasSize(7);
            assertThat(resumo.trabalhadoMin()).isEqualTo(4 * 480);
            assertThat(resumo.previstoMin()).isEqualTo(5 * 480);
            assertThat(resumo.faltas()).isEqualTo(1);
            assertThat(resumo.saldoMin()).isEqualTo(-480);

            FechamentoPeriodo fechamento = calculadora().fechar(resumo, 120);
            assertThat(fechamento.fechavel()).isTrue();
            assertThat(fechamento.saldoFinalMin()).isEqualTo(120 - 480);
        }

        @Test
        void interjornadaMenorQue11hGeraAlerta() {
            List<Marcacao> marcacoes = List.of(
                    m(ENTRADA, SEG, "13:00"), m(ALMOCO_INICIO, SEG, "17:00"), m(ALMOCO_FIM, SEG, "18:00"),
                    m(SAIDA, SEG, "22:00"),
                    m(ENTRADA, TER, "07:00"), m(ALMOCO_INICIO, TER, "11:00"), m(ALMOCO_FIM, TER, "12:00"),
                    m(SAIDA, TER, "16:00"));

            ResumoPeriodo resumo = calculadora().calcularPeriodo(CONTRATO_8H, SEG, TER, marcacoes);

            assertThat(resumo.dias().get(0).ocorrencias()).isEmpty();
            assertThat(resumo.dias().get(1).ocorrencias()).containsExactly(Ocorrencia.INTERJORNADA_INSUFICIENTE);
        }

        @Test
        void inconsistenciaImpedeOFechamento() {
            List<Marcacao> marcacoes = List.of(m(ENTRADA, SEG, "08:00"));
            ResumoPeriodo resumo = calculadora().calcularPeriodo(CONTRATO_8H, SEG, SEG, marcacoes);

            FechamentoPeriodo fechamento = calculadora().fechar(resumo, 0);

            assertThat(fechamento.fechavel()).isFalse();
            assertThat(fechamento.pendencias()).singleElement()
                    .satisfies(p -> {
                        assertThat(p.data()).isEqualTo(SEG);
                        assertThat(p.motivo()).contains("JORNADA_SEM_SAIDA");
                    });
        }

        @Test
        void periodoQueAindaNaoTerminouNaoFecha() {
            CalculadoraJornada calc = calculadoraEm(SEX.atTime(12, 0));
            ResumoPeriodo resumo = calc.calcularPeriodo(CONTRATO_8H, SEG, SEX, diaPadrao(SEG));

            assertThat(calc.fechar(resumo, 0).fechavel()).isFalse();
        }

        @Test
        void periodoInvertidoEErro() {
            assertThatThrownBy(() -> calculadora().calcularPeriodo(CONTRATO_8H, TER, SEG, List.of()))
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }

    @Nested
    @DisplayName("Feriados e ausências (calendário)")
    class FeriadosEAusencias {

        static final DiaEspecial NATAL = DiaEspecial.feriado("Natal");

        @Test
        @DisplayName("feriado em dia útil: sem jornada prevista, sem falta")
        void feriadoSemMarcacaoNaoEFalta() {
            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SEG, List.of(), NATAL);
            assertThat(dia.previstoMin()).isZero();
            assertThat(dia.saldoMin()).isZero();
            assertThat(dia.ocorrencias()).doesNotContain(Ocorrencia.FALTA);
            assertThat(dia.tipoDia()).isEqualTo(TipoDia.FERIADO);
            assertThat(dia.descricaoDia()).isEqualTo("Natal");
        }

        @Test
        @DisplayName("trabalhar no feriado vira saldo positivo, alerta e extra de 100%")
        void trabalhoNoFeriado() {
            ResumoPeriodo r = calculadora().calcularPeriodo(CONTRATO_8H, SEG, SEG, diaPadrao(SEG),
                    Calendario.de(java.util.Map.of(SEG, NATAL)));
            JornadaDia dia = r.dias().get(0);
            assertThat(dia.saldoMin()).isEqualTo(480);
            assertThat(dia.ocorrencias()).contains(Ocorrencia.TRABALHO_EM_DIA_SEM_JORNADA);
            assertThat(r.adicionais().extras100Min()).isEqualTo(480);
            assertThat(r.adicionais().extras50Min()).isZero();
        }

        @Test
        @DisplayName("férias e atestado: sem falta, abonam a jornada do dia")
        void feriasEAtestado() {
            Calendario c = Calendario.de(java.util.Map.of(
                    SEG, new DiaEspecial(TipoDia.FERIAS, "Férias", 0),
                    TER, new DiaEspecial(TipoDia.ATESTADO, "Atestado médico", 0),
                    SAB, new DiaEspecial(TipoDia.FERIAS, "Férias", 0)));
            ResumoPeriodo r = calculadora().calcularPeriodo(CONTRATO_8H, SEG, SAB, List.of(), c);
            assertThat(r.faltas()).isEqualTo(3); // quarta, quinta e sexta sem marcação
            assertThat(r.dias(TipoDia.FERIAS)).isEqualTo(2);
            assertThat(r.dias(TipoDia.ATESTADO)).isEqualTo(1);
            assertThat(r.abonadoMin(TipoDia.FERIAS)).isEqualTo(480); // sábado não é dia da escala
            assertThat(r.abonadoMin(TipoDia.ATESTADO)).isEqualTo(480);
            assertThat(r.previstoMin()).isEqualTo(3 * 480);
        }

        @Test
        @DisplayName("abono parcial: reduz a jornada prevista e cobre a saída para a consulta")
        void abonoParcial() {
            List<Marcacao> meioDia = List.of(m(ENTRADA, SEG, "08:00"), m(ALMOCO_INICIO, SEG, "12:00"),
                    m(ALMOCO_FIM, SEG, "13:00"), m(SAIDA, SEG, "15:00"));
            JornadaDia sem = calculadora().calcularDia(CONTRATO_8H, SEG, meioDia);
            JornadaDia com = calculadora().calcularDia(CONTRATO_8H, SEG, meioDia,
                    new DiaEspecial(TipoDia.ABONO, "Consulta médica", 120));
            assertThat(sem.saldoMin()).isEqualTo(-120);
            assertThat(com.previstoMin()).isEqualTo(360);
            assertThat(com.saldoMin()).isZero();
            assertThat(com.tipoDia()).isEqualTo(TipoDia.ABONO);
            assertThat(com.abonadoMin()).isEqualTo(120);
        }

        @Test
        @DisplayName("abono parcial sem nenhuma marcação continua sendo falta")
        void abonoParcialSemMarcacaoEFalta() {
            JornadaDia dia = calculadora().calcularDia(CONTRATO_8H, SEG, List.of(),
                    new DiaEspecial(TipoDia.ABONO, "Consulta", 120));
            assertThat(dia.falta()).isTrue();
            assertThat(dia.previstoMin()).isEqualTo(360);
        }

        @Test
        @DisplayName("domingo de folga trabalhado é extra de 100%; sábado de folga, 50%")
        void adicionaisDeFolga() {
            LocalDate dom = SEG.plusDays(6);
            List<Marcacao> fimDeSemana = new ArrayList<>();
            fimDeSemana.addAll(List.of(m(ENTRADA, SAB, "08:00"), m(SAIDA, SAB, "10:00")));
            fimDeSemana.addAll(List.of(m(ENTRADA, dom, "08:00"), m(SAIDA, dom, "11:00")));
            ResumoPeriodo r = calculadora().calcularPeriodo(CONTRATO_8H, SAB, dom, fimDeSemana);
            assertThat(r.adicionais().extras50Min()).isEqualTo(120);
            assertThat(r.adicionais().extras100Min()).isEqualTo(180);
            assertThat(r.dias().get(0).tipoDia()).isEqualTo(TipoDia.FOLGA);
        }

        @Test
        @DisplayName("feriado fora do contrato não muda nada (antes da admissão)")
        void foraDoContrato() {
            Contrato admitidoDepois = new Contrato(480, Contrato.SEGUNDA_A_SEXTA, null, TER, null);
            JornadaDia dia = calculadora().calcularDia(admitidoDepois, SEG, List.of(), NATAL);
            assertThat(dia.tipoDia()).isEqualTo(TipoDia.FORA_DO_CONTRATO);
            assertThat(dia.descricaoDia()).isNull();
            assertThat(dia.abonadoMin()).isZero();
        }

        @Test
        @DisplayName("só abono pode ser parcial; dia especial não pode ser trabalho")
        void validacao() {
            assertThatThrownBy(() -> new DiaEspecial(TipoDia.FERIAS, "x", 60)).isInstanceOf(IllegalArgumentException.class);
            assertThatThrownBy(() -> new DiaEspecial(TipoDia.TRABALHO, "x", 0)).isInstanceOf(IllegalArgumentException.class);
        }
    }
}
