package br.com.pontoeletronico.api;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.pontoeletronico.dominio.ProjetoRepository;
import br.com.pontoeletronico.servico.ProjetosExternos;
import com.jayway.jsonpath.JsonPath;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/** Fase 5 (atividade agregada: RF04, RF05, RF10, RF15) e fase 6 (projetos: RF03, RF11). */
class Fase5e6Test extends IntegracaoBase {

    static final ZoneId SP = ZoneId.of("America/Sao_Paulo");

    @MockitoBean
    ProjetosExternos externos;
    @Autowired
    ProjetoRepository projetoRepository;

    String corpo(Object... pares) throws Exception {
        Map<String, Object> mapa = new LinkedHashMap<>();
        for (int i = 0; i < pares.length; i += 2) {
            mapa.put((String) pares[i], pares[i + 1]);
        }
        return json.writeValueAsString(mapa);
    }

    static Map<String, Object> trecho(Instant inicio, Instant fim, String estado) {
        return Map.of("id", UUID.randomUUID(), "inicio", inicio.toString(), "fim", fim.toString(), "estado", estado);
    }

    static String periodo() {
        LocalDate hoje = LocalDate.now(SP);
        return "?de=" + hoje.minusDays(2) + "&ate=" + hoje.plusDays(1);
    }

    @Test
    void rf15Rf04Rf05Rf10AtividadeAgregadaComAlertaEJustificativa() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "500");
        String token = tokenDoComputador(a);
        Instant base = Instant.now().truncatedTo(ChronoUnit.MINUTES).minus(3, ChronoUnit.HOURS);

        Map<String, Object> ativo = trecho(base, base.plus(60, ChronoUnit.MINUTES), "ATIVO");
        String lote = json.writeValueAsString(Map.of("trechos", List.of(ativo,
                trecho(base.plus(60, ChronoUnit.MINUTES), base.plus(90, ChronoUnit.MINUTES), "OCIOSO"),
                trecho(base.plus(90, ChronoUnit.MINUTES), base.plus(100, ChronoUnit.MINUTES), "OCIOSO"))));
        comToken(post("/api/ponto/atividade"), token, lote)
                .andExpect(status().isOk()).andExpect(jsonPath("$.novos").value(3));
        // Reenvio (fila do navegador) não duplica.
        comToken(post("/api/ponto/atividade"), token, json.writeValueAsString(Map.of("trechos", List.of(ativo))))
                .andExpect(jsonPath("$.novos").value(0));

        // Trecho no futuro ou sem duração é recusado.
        comToken(post("/api/ponto/atividade"), token, json.writeValueAsString(Map.of("trechos", List.of(
                trecho(Instant.now().plus(1, ChronoUnit.HOURS), Instant.now().plus(2, ChronoUnit.HOURS), "ATIVO")))))
                .andExpect(status().isUnprocessableEntity());

        // RF04: o colaborador vê a própria atividade e o alerta de 40 min.
        getComToken("/api/ponto/atividade" + periodo(), token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ativoMin").value(60))
                .andExpect(jsonPath("$.ociosoMin").value(40))
                .andExpect(jsonPath("$.alertas").value(1))
                .andExpect(jsonPath("$.alertasPendentes").value(1));

        // RF10: o RH vê o mesmo (média e alerta pendente).
        getComToken("/api/equipe/atividade" + periodo(), rh.token())
                .andExpect(jsonPath("$[0].ociosoMin").value(40))
                .andExpect(jsonPath("$[0].mediaOciosaDiaMin").value(40))
                .andExpect(jsonPath("$[0].alertasPendentes").value(1));
        getComToken("/api/equipe/colaboradores/" + a.colaboradorId() + "/atividade" + periodo(), rh.token())
                .andExpect(jsonPath("$.alertas").value(1));

        // RF05: "Outro" exige explicação; "Reunião" basta.
        LocalDate hoje = LocalDate.now(SP);
        comToken(post("/api/ponto/atividade/justificativa"), token, corpo("inicio", base.plus(60, ChronoUnit.MINUTES).toString(),
                "fim", base.plus(100, ChronoUnit.MINUTES).toString(), "justificativa", "OUTRO",
                "de", hoje.minusDays(2).toString(), "ate", hoje.plusDays(1).toString()))
                .andExpect(status().isUnprocessableEntity());
        comToken(post("/api/ponto/atividade/justificativa"), token, corpo("inicio", base.plus(60, ChronoUnit.MINUTES).toString(),
                "fim", base.plus(100, ChronoUnit.MINUTES).toString(), "justificativa", "REUNIAO", "texto", "Planejamento",
                "de", hoje.minusDays(2).toString(), "ate", hoje.plusDays(1).toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.alertasPendentes").value(0));
        getComToken("/api/equipe/atividade" + periodo(), rh.token())
                .andExpect(jsonPath("$[0].alertasPendentes").value(0));
    }

    @Test
    void rf15AtividadeSoDoNavegadorAutorizadoEDoProprioColaborador() throws Exception {
        Rh rh = novaEmpresaComRh();
        Instant fim = Instant.now().minus(5, ChronoUnit.MINUTES);
        String lote = json.writeValueAsString(Map.of("trechos", List.of(trecho(fim.minus(5, ChronoUnit.MINUTES), fim, "ATIVO"))));
        // O RH no painel (sem colaborador e sem navegador autorizado) não registra atividade.
        comToken(post("/api/ponto/atividade"), rh.token(), lote).andExpect(status().is4xxClientError());
        // Colaborador sem token não acessa a atividade de ninguém.
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/ponto/atividade" + periodo()))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void rf10AcessoCruzadoEntreEmpresasEEquipes() throws Exception {
        Rh rh = novaEmpresaComRh();
        Rh outra = novaEmpresaComRh();
        Computador membro = novoColaboradorComComputador(rh, "510");
        Computador fora = novoColaboradorComComputador(rh, "511");
        Computador deOutraEmpresa = novoColaboradorComComputador(outra, "510");

        // RH de outra empresa não vê ninguém daqui.
        getComToken("/api/equipe/colaboradores/" + membro.colaboradorId() + "/atividade" + periodo(), outra.token())
                .andExpect(status().isNotFound());
        getComToken("/api/equipe/atividade" + periodo(), outra.token())
                .andExpect(jsonPath("$", Matchers.hasSize(1)))
                .andExpect(jsonPath("$[0].colaboradorId").value(deOutraEmpresa.colaboradorId().toString()));

        // Gestor vê só a própria equipe.
        String emailGestor = "gestor-" + UUID.randomUUID() + "@empresa.test";
        String g = comToken(post("/api/rh/colaboradores"), rh.token(), corpo("nome", "Gestora", "email", emailGestor,
                "senha", "senha-da-gestora", "matricula", "512", "dataAdmissao", "2026-01-05"))
                .andReturn().getResponse().getContentAsString();
        String gestorId = JsonPath.read(g, "$.id");
        comToken(put("/api/rh/colaboradores/" + gestorId + "/perfil"), rh.token(), corpo("perfil", "GESTOR"));
        comToken(put("/api/rh/colaboradores/" + membro.colaboradorId() + "/gestor"), rh.token(), corpo("gestorId", gestorId));
        String tokenGestor = JsonPath.read(loginPainel(emailGestor, "senha-da-gestora").andReturn().getResponse()
                .getContentAsString(), "$.token");
        getComToken("/api/equipe/atividade" + periodo(), tokenGestor)
                .andExpect(jsonPath("$", Matchers.hasSize(1)))
                .andExpect(jsonPath("$[0].colaboradorId").value(membro.colaboradorId().toString()));
        getComToken("/api/equipe/colaboradores/" + fora.colaboradorId() + "/atividade" + periodo(), tokenGestor)
                .andExpect(status().isNotFound());
        getComToken("/api/equipe/alocacao" + periodo(), tokenGestor)
                .andExpect(jsonPath("$.pessoas", Matchers.hasSize(1)));

        // Colaborador comum não entra no acompanhamento de equipe nem no cadastro de projetos.
        String tokenColab = tokenDoComputador(membro);
        getComToken("/api/equipe/atividade" + periodo(), tokenColab).andExpect(status().isForbidden());
        getComToken("/api/rh/projetos", tokenColab).andExpect(status().isForbidden());
    }

    @Test
    void rf03Rf11ProjetoEscolhidoNaJornadaEHorasPorProjeto() throws Exception {
        Rh rh = novaEmpresaComRh();
        Rh outra = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "520");
        String token = tokenDoComputador(a);

        String portal = JsonPath.read(comToken(post("/api/rh/projetos"), rh.token(), corpo("nome", "Portal do cliente",
                "descricao", "Novo portal")).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        String app = JsonPath.read(comToken(post("/api/rh/projetos"), rh.token(), corpo("nome", "App interno"))
                .andReturn().getResponse().getContentAsString(), "$.id");
        comToken(post("/api/rh/projetos"), rh.token(), corpo("nome", "portal do CLIENTE"))
                .andExpect(status().isConflict());

        // Outra empresa não edita nem vê os projetos daqui.
        comToken(put("/api/rh/projetos/" + portal), outra.token(), corpo("nome", "X", "ativo", false))
                .andExpect(status().isNotFound());
        getComToken("/api/rh/projetos", outra.token()).andExpect(jsonPath("$", Matchers.hasSize(0)));

        // RF03: o colaborador vê os projetos ativos e escolhe um.
        getComToken("/api/ponto/projetos", token).andExpect(jsonPath("$", Matchers.hasSize(2)));
        comToken(put("/api/ponto/alocacao"), token, corpo("projetoId", portal)).andExpect(status().isNoContent());
        getComToken("/api/ponto/alocacao" + periodo(), token).andExpect(jsonPath("$.atual.nome").value("Portal do cliente"));
        // Projeto de outra empresa não existe para ele.
        String alheio = JsonPath.read(comToken(post("/api/rh/projetos"), outra.token(), corpo("nome", "Alheio"))
                .andReturn().getResponse().getContentAsString(), "$.id");
        comToken(put("/api/ponto/alocacao"), token, corpo("projetoId", alheio)).andExpect(status().isNotFound());

        // Projeto encerrado some da lista e não pode ser escolhido.
        comToken(put("/api/rh/projetos/" + app), rh.token(), corpo("nome", "App interno", "ativo", false))
                .andExpect(status().isOk()).andExpect(jsonPath("$.ativo").value(false));
        getComToken("/api/ponto/projetos", token).andExpect(jsonPath("$", Matchers.hasSize(1)));
        comToken(put("/api/ponto/alocacao"), token, corpo("projetoId", app)).andExpect(status().isUnprocessableEntity());

        // RF11: 2 h de trabalho; 1 h 30 no portal, depois 30 min no app (alocações retroativas só para o teste).
        Instant entrada = Instant.now().truncatedTo(ChronoUnit.MINUTES).minus(3, ChronoUnit.HOURS);
        bater(token, "ENTRADA", entrada);
        bater(token, "SAIDA", entrada.plus(2, ChronoUnit.HOURS));
        comToken(put("/api/ponto/alocacao"), token, corpo("projetoId", null)).andExpect(status().isNoContent());
        UUID colab = a.colaboradorId();
        projetoRepository.abrir(rh.empresaId(), colab, UUID.fromString(portal), entrada.minus(10, ChronoUnit.MINUTES));
        projetoRepository.fecharAberta(rh.empresaId(), colab, entrada.plus(90, ChronoUnit.MINUTES));
        projetoRepository.abrir(rh.empresaId(), colab, UUID.fromString(app), entrada.plus(90, ChronoUnit.MINUTES));

        getComToken("/api/equipe/alocacao" + periodo(), rh.token())
                .andExpect(jsonPath("$.totalMin").value(120))
                .andExpect(jsonPath("$.projetos[0].projeto").value("Portal do cliente"))
                .andExpect(jsonPath("$.projetos[0].minutos").value(90))
                .andExpect(jsonPath("$.projetos[1].minutos").value(30))
                .andExpect(jsonPath("$.pessoas[0].projetoAtual").value("App interno"));
        getComToken("/api/ponto/alocacao" + periodo(), token)
                .andExpect(jsonPath("$.periodo[0].minutos").value(90));
    }

    @Test
    void rf11ImportaDoGithubEDoJiraSemDuplicar() throws Exception {
        Rh rh = novaEmpresaComRh();
        when(externos.github(eq("minha-org"), any())).thenReturn(List.of(
                new ProjetosExternos.Externo("minha-org/portal", "portal", "Site"),
                new ProjetosExternos.Externo("minha-org/api", "api", null)));
        when(externos.jira(eq("minhaempresa.atlassian.net"), any(), any())).thenReturn(List.of(
                new ProjetosExternos.Externo("PORT", "portal", "Mesmo nome do repositório")));

        comToken(post("/api/rh/projetos/importacao"), rh.token(), corpo("origem", "GITHUB", "conta", "minha-org"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.novos").value(2));
        comToken(post("/api/rh/projetos/importacao"), rh.token(), corpo("origem", "GITHUB", "conta", "minha-org"))
                .andExpect(jsonPath("$.novos").value(0)).andExpect(jsonPath("$.existentes").value(2));
        // Nome repetido entre origens ganha o prefixo da origem.
        comToken(post("/api/rh/projetos/importacao"), rh.token(), corpo("origem", "JIRA", "conta", "minhaempresa.atlassian.net",
                "email", "rh@empresa.test", "token", "segredo"))
                .andExpect(jsonPath("$.nomes[0]").value("Jira PORT"));
        getComToken("/api/rh/projetos", rh.token())
                .andExpect(jsonPath("$", Matchers.hasSize(3)))
                .andExpect(jsonPath("$[?(@.nome == 'Jira PORT')].origem").value(Matchers.contains("JIRA")));
    }

    void bater(String token, String tipo, Instant momento) throws Exception {
        comToken(post("/api/ponto/registros"), token, json.writeValueAsString(Map.of("registros", List.of(
                Map.of("id", UUID.randomUUID(), "tipo", tipo, "momento", momento.toString())))))
                .andExpect(status().isOk());
    }
}
