package br.com.pontoeletronico.jornada;

import static org.assertj.core.api.Assertions.assertThat;

import br.com.pontoeletronico.jornada.Alocacoes.Alocacao;
import br.com.pontoeletronico.jornada.Alocacoes.Periodo;
import br.com.pontoeletronico.jornada.Atividade.Estado;
import br.com.pontoeletronico.jornada.Atividade.Justificativa;
import br.com.pontoeletronico.jornada.Atividade.Trecho;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Fase 5 (RF04, RF05, RF10) e fase 6 (RF11): cálculo puro da atividade agregada e do tempo por projeto. */
class AtividadeEAlocacoesTest {

    static final ZoneId SP = ZoneId.of("America/Sao_Paulo");

    static Instant as(String hora) {
        return Instant.parse("2026-12-14T" + hora + ":00-03:00");
    }

    @Test
    void rf10OciosidadeAcimaDe25MinutosViraAlerta() {
        List<Trecho> trechos = List.of(
                Trecho.de(as("08:00"), as("10:00"), Estado.ATIVO),
                Trecho.de(as("10:00"), as("10:20"), Estado.OCIOSO), // 20 min: não alerta
                Trecho.de(as("10:20"), as("11:00"), Estado.ATIVO),
                Trecho.de(as("11:00"), as("11:26"), Estado.OCIOSO)); // 26 min: alerta
        Atividade.Resumo r = Atividade.resumir(trechos, SP);
        assertThat(r.ativoMin()).isEqualTo(160);
        assertThat(r.ociosoMin()).isEqualTo(46);
        assertThat(r.alertas()).isEqualTo(1);
        assertThat(r.alertasPendentes()).isEqualTo(1);
        assertThat(r.dias()).singleElement().satisfies(d -> {
            assertThat(d.data()).isEqualTo(LocalDate.of(2026, 12, 14));
            assertThat(d.alertas()).singleElement().satisfies(o -> assertThat(o.minutos()).isEqualTo(26));
        });
    }

    @Test
    void rf10ExatamenteVinteECincoMinutosNaoAlerta() {
        List<Atividade.Ociosidade> o = Atividade.ociosidades(List.of(Trecho.de(as("09:00"), as("09:25"), Estado.OCIOSO)));
        assertThat(o).singleElement().satisfies(x -> assertThat(x.alerta()).isFalse());
    }

    @Test
    void rf04TrechosOciososDeLotesSeguidosSaoUmaOciosidadeSo() {
        // O navegador manda em lotes de 5 min: 3 trechos ociosos com 1 min de buraco somam 29 min e alertam.
        List<Atividade.Ociosidade> o = Atividade.ociosidades(List.of(
                Trecho.de(as("14:00"), as("14:10"), Estado.OCIOSO),
                Trecho.de(as("14:11"), as("14:20"), Estado.OCIOSO),
                Trecho.de(as("14:20"), as("14:29"), Estado.OCIOSO)));
        assertThat(o).singleElement().satisfies(x -> {
            assertThat(x.inicio()).isEqualTo(as("14:00"));
            assertThat(x.minutos()).isEqualTo(29);
            assertThat(x.alerta()).isTrue();
        });
    }

    @Test
    void rf05JustificativaDeQualquerTrechoValeParaAOciosidade() {
        Atividade.Resumo r = Atividade.resumir(List.of(
                Trecho.de(as("14:00"), as("14:15"), Estado.OCIOSO),
                new Trecho(as("14:15"), as("14:40"), Estado.OCIOSO, Justificativa.REUNIAO, "Planejamento")), SP);
        assertThat(r.alertas()).isEqualTo(1);
        assertThat(r.alertasPendentes()).isZero();
        assertThat(r.dias().getFirst().alertas().getFirst().justificativa()).isEqualTo(Justificativa.REUNIAO);
    }

    @Test
    void rf10TempoSobrepostoNaoContaDuasVezesEMediaEhPorDiaMedido() {
        Atividade.Resumo r = Atividade.resumir(List.of(
                Trecho.de(as("08:00"), as("09:00"), Estado.ATIVO),
                Trecho.de(as("08:30"), as("09:30"), Estado.ATIVO), // reenviado por outro navegador
                Trecho.de(as("10:00"), as("10:30"), Estado.OCIOSO),
                Trecho.de(Instant.parse("2026-12-15T13:00:00Z"), Instant.parse("2026-12-15T13:10:00Z"), Estado.OCIOSO)), SP);
        assertThat(r.ativoMin()).isEqualTo(90);
        assertThat(r.ociosoMin()).isEqualTo(40);
        assertThat(r.dias()).hasSize(2);
        assertThat(r.mediaOciosaDiaMin()).isEqualTo(20);
    }

    @Test
    void rf10SemMedicaoTudoZero() {
        Atividade.Resumo r = Atividade.resumir(List.of(), SP);
        assertThat(r.dias()).isEmpty();
        assertThat(r.mediaOciosaDiaMin()).isZero();
    }

    @Test
    void rf11PeriodosTrabalhadosIgnoramAlmocoEFicamAbertosAteAgora() {
        List<Marcacao> m = List.of(
                Marcacao.de(TipoRegistro.ENTRADA, as("08:00")),
                Marcacao.de(TipoRegistro.ALMOCO_INICIO, as("12:00")),
                Marcacao.de(TipoRegistro.ALMOCO_FIM, as("13:00")));
        assertThat(Alocacoes.periodosTrabalhados(m, as("15:00"))).containsExactly(
                new Periodo(as("08:00"), as("12:00")), new Periodo(as("13:00"), as("15:00")));
    }

    @Test
    void rf11MarcacaoForaDeOrdemNaoCriaTempo() {
        List<Marcacao> m = List.of(
                Marcacao.de(TipoRegistro.SAIDA, as("07:00")),
                Marcacao.de(TipoRegistro.ENTRADA, as("08:00")),
                Marcacao.de(TipoRegistro.ENTRADA, as("08:30")),
                Marcacao.de(TipoRegistro.SAIDA, as("10:00")));
        assertThat(Alocacoes.periodosTrabalhados(m, as("18:00"))).containsExactly(new Periodo(as("08:00"), as("10:00")));
    }

    @Test
    void rf11SaidaEsquecidaNaoViraTempoDeProjetoNoFimDeSemana() {
        // Sexta: entrada e volta do almoço, sem saída. Segunda: dia normal. O trecho de sexta à tarde não conta.
        Instant sexta = Instant.parse("2026-12-11T08:00:00-03:00");
        Instant segunda = Instant.parse("2026-12-14T08:00:00-03:00");
        List<Marcacao> m = List.of(
                Marcacao.de(TipoRegistro.ENTRADA, sexta),
                Marcacao.de(TipoRegistro.ALMOCO_INICIO, sexta.plusSeconds(4 * 3600)),
                Marcacao.de(TipoRegistro.ALMOCO_FIM, sexta.plusSeconds(5 * 3600)),
                Marcacao.de(TipoRegistro.ENTRADA, segunda),
                Marcacao.de(TipoRegistro.SAIDA, segunda.plusSeconds(4 * 3600)));
        assertThat(Alocacoes.periodosTrabalhados(m, segunda.plusSeconds(10 * 3600))).containsExactly(
                new Periodo(sexta, sexta.plusSeconds(4 * 3600)), new Periodo(segunda, segunda.plusSeconds(4 * 3600)));
        // Aberto há mais de 16 h e "agora" muito depois: também não conta.
        assertThat(Alocacoes.periodosTrabalhados(List.of(Marcacao.de(TipoRegistro.ENTRADA, sexta)), segunda)).isEmpty();
    }

    @Test
    void rf11TempoPorProjetoEhAlocacaoDentroDoTrabalhado() {
        UUID portal = UUID.randomUUID();
        UUID app = UUID.randomUUID();
        List<Periodo> trabalhado = List.of(new Periodo(as("08:00"), as("12:00")), new Periodo(as("13:00"), as("17:00")));
        List<Alocacao> alocacoes = List.of(
                new Alocacao(portal, as("07:50"), as("10:30")), // escolheu antes de bater a entrada
                new Alocacao(app, as("10:30"), null)); // ainda aberta: até agora
        Map<UUID, Long> min = Alocacoes.minutosPorProjeto(alocacoes, trabalhado, as("16:00"));
        assertThat(min).containsEntry(portal, 150L).containsEntry(app, 90L + 180L);
    }
}
