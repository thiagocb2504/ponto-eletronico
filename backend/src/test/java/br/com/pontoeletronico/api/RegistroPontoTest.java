package br.com.pontoeletronico.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

/** RF02 (registro), RF16 (sincronização offline idempotente), RF04/RF09 (jornada), RF06/RF12 (ajustes). */
class RegistroPontoTest extends IntegracaoBase {

    static final ZoneId SP = ZoneId.of("America/Sao_Paulo");
    /** Segunda-feira já passada: o dia está fechado no cálculo. */
    static final LocalDate DIA = LocalDate.of(2026, 11, 30);

    @Autowired
    JdbcClient jdbc;

    static Instant as(String hora) {
        return DIA.atTime(LocalTime.parse(hora)).atZone(SP).toInstant();
    }

    String lote(Object... pares) throws Exception {
        List<Map<String, Object>> registros = new java.util.ArrayList<>();
        for (int i = 0; i < pares.length; i += 3) {
            registros.add(Map.of("id", pares[i], "tipo", pares[i + 1], "momento", pares[i + 2].toString()));
        }
        return json.writeValueAsString(Map.of("registros", registros));
    }

    @Test
    void navegadorAutorizadoRegistraJornadaEReenvioNaoDuplica() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "100");
        String token = tokenDoComputador(a);
        UUID e = UUID.randomUUID();
        UUID ai = UUID.randomUUID();
        UUID af = UUID.randomUUID();
        UUID s = UUID.randomUUID();
        String corpo = lote(e, "ENTRADA", as("08:00"), ai, "ALMOCO_INICIO", as("12:00"),
                af, "ALMOCO_FIM", as("13:00"), s, "SAIDA", as("17:00"));

        comToken(post("/api/ponto/registros"), token, corpo)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].situacao").value(org.hamcrest.Matchers.everyItem(
                        org.hamcrest.Matchers.is("CRIADO"))));

        // A fila offline reenvia após uma queda de rede: nada duplica.
        comToken(post("/api/ponto/registros"), token, corpo)
                .andExpect(jsonPath("$[*].situacao").value(org.hamcrest.Matchers.everyItem(
                        org.hamcrest.Matchers.is("DUPLICADO"))));

        getComToken("/api/ponto/registros?de=" + DIA + "&ate=" + DIA, token)
                .andExpect(jsonPath("$.length()").value(4))
                .andExpect(jsonPath("$[0].tipo").value("ENTRADA"))
                .andExpect(jsonPath("$[0].origem").value("AGENTE"));

        getComToken("/api/ponto/jornada?de=" + DIA + "&ate=" + DIA, token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trabalhadoMin").value(480))
                .andExpect(jsonPath("$.saldoMin").value(0))
                .andExpect(jsonPath("$.dias[0].intervaloMin").value(60));
    }

    @Test
    void idDeOutroColaboradorERejeitado() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador ana = novoColaboradorComComputador(rh, "101");
        Computador bia = novoColaboradorComComputador(rh, "102");
        UUID id = UUID.randomUUID();

        comToken(post("/api/ponto/registros"), tokenDoComputador(ana), lote(id, "ENTRADA", as("08:00")));
        comToken(post("/api/ponto/registros"), tokenDoComputador(bia), lote(id, "ENTRADA", as("08:00")))
                .andExpect(jsonPath("$[0].situacao").value("REJEITADO"));
    }

    @Test
    void marcacaoNoFuturoERejeitada() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "103");

        comToken(post("/api/ponto/registros"), tokenDoComputador(a),
                lote(UUID.randomUUID(), "ENTRADA", Instant.now().plus(1, ChronoUnit.HOURS)))
                .andExpect(jsonPath("$[0].situacao").value("REJEITADO"));
    }

    @Test
    void pontoSoEBatidoEmNavegadorAutorizado() throws Exception {
        Rh rh = novaEmpresaComRh();
        String email = "painel-" + UUID.randomUUID() + "@empresa.test";
        comToken(post("/api/rh/colaboradores"), rh.token(), json.writeValueAsString(Map.of(
                "nome", "Carla", "email", email, "senha", "senha-da-carla-1", "matricula", "104",
                "dataAdmissao", "2026-01-05"))).andExpect(status().isCreated());
        // O colaborador entra no painel para ver o saldo, mas esse token não carrega dispositivo.
        String tokenPainel = JsonPath.read(loginPainel(email, "senha-da-carla-1")
                .andReturn().getResponse().getContentAsString(), "$.token");

        getComToken("/api/ponto/jornada?de=" + DIA + "&ate=" + DIA, tokenPainel).andExpect(status().isOk());
        comToken(post("/api/ponto/registros"), tokenPainel, lote(UUID.randomUUID(), "ENTRADA", as("08:00")))
                .andExpect(status().isForbidden());
    }

    @Test
    void loginPorSenhaNoNavegadorAutorizadoPodeRegistrarPonto() throws Exception {
        Rh rh = novaEmpresaComRh();
        String email = "senha-" + UUID.randomUUID() + "@empresa.test";
        String criado = comToken(post("/api/rh/colaboradores"), rh.token(), json.writeValueAsString(Map.of(
                "nome", "Davi", "email", email, "senha", "senha-do-davi-1", "matricula", "109",
                "dataAdmissao", "2026-01-05"))).andReturn().getResponse().getContentAsString();
        String colaboradorId = JsonPath.read(criado, "$.id");
        String disp = comToken(post("/api/rh/dispositivos"), rh.token(), json.writeValueAsString(Map.of(
                "colaboradorId", colaboradorId, "sistema", "WINDOWS", "serial", "PC-" + UUID.randomUUID())))
                .andReturn().getResponse().getContentAsString();
        String serial = JsonPath.read(disp, "$.dispositivo.serial");
        String tokenDisp = JsonPath.read(disp, "$.tokenDispositivo");

        String sessao = mvc.perform(post("/api/auth/login").contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("email", email, "senha", "senha-do-davi-1",
                                "serial", serial, "tokenDispositivo", tokenDisp))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispositivoId").isNotEmpty())
                .andReturn().getResponse().getContentAsString();

        comToken(post("/api/ponto/registros"), JsonPath.read(sessao, "$.token"), lote(UUID.randomUUID(), "ENTRADA", as("08:00")))
                .andExpect(jsonPath("$[0].situacao").value("CRIADO"));
    }

    @Test
    void navegadorAutorizadoDeOutraPessoaNaoDaDireitoABaterPonto() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador doColega = novoColaboradorComComputador(rh, "110");
        String email = "outro-" + UUID.randomUUID() + "@empresa.test";
        comToken(post("/api/rh/colaboradores"), rh.token(), json.writeValueAsString(Map.of(
                "nome", "Eva", "email", email, "senha", "senha-da-eva-12", "matricula", "111",
                "dataAdmissao", "2026-01-05")));

        String sessao = mvc.perform(post("/api/auth/login").contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("email", email, "senha", "senha-da-eva-12",
                                "serial", doColega.serial(), "tokenDispositivo", doColega.tokenDispositivo()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispositivoId").doesNotExist())
                .andReturn().getResponse().getContentAsString();

        comToken(post("/api/ponto/registros"), JsonPath.read(sessao, "$.token"), lote(UUID.randomUUID(), "ENTRADA", as("08:00")))
                .andExpect(status().isForbidden());
    }

    @Test
    void registroDePontoNaoPodeSerAlteradoNemApagadoNoBanco() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "105");
        UUID id = UUID.randomUUID();
        comToken(post("/api/ponto/registros"), tokenDoComputador(a), lote(id, "ENTRADA", as("08:00")));

        assertThatThrownBy(() -> jdbc.sql("update registro_ponto set momento = now() where id = :id")
                .param("id", id).update()).rootCause().hasMessageContaining("somente inserção");
        assertThatThrownBy(() -> jdbc.sql("delete from registro_ponto where id = :id")
                .param("id", id).update()).rootCause().hasMessageContaining("somente inserção");
        assertThatThrownBy(() -> jdbc.sql("delete from log_auditoria").update())
                .rootCause().hasMessageContaining("somente inserção");
    }

    @Test
    void ajusteDeInclusaoAprovadoEntraNoCalculo() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "106");
        String token = tokenDoComputador(a);
        comToken(post("/api/ponto/registros"), token, lote(
                UUID.randomUUID(), "ENTRADA", as("08:00"), UUID.randomUUID(), "ALMOCO_INICIO", as("12:00"),
                UUID.randomUUID(), "ALMOCO_FIM", as("13:00")));

        getComToken("/api/ponto/jornada?de=" + DIA + "&ate=" + DIA, token)
                .andExpect(jsonPath("$.diasComInconsistencia").value(1));

        String pedido = comToken(post("/api/ponto/ajustes/inclusao"), token, json.writeValueAsString(Map.of(
                "tipo", "SAIDA", "momento", as("17:00").toString(), "justificativa", "Esqueci de registrar a saída")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDENTE"))
                .andReturn().getResponse().getContentAsString();
        String ajusteId = JsonPath.read(pedido, "$.id");

        getComToken("/api/rh/ajustes", rh.token()).andExpect(jsonPath("$[0].id").value(ajusteId));
        comToken(post("/api/rh/ajustes/" + ajusteId + "/decisao"), rh.token(),
                json.writeValueAsString(Map.of("aprovado", true)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APROVADO"));

        getComToken("/api/ponto/registros?de=" + DIA + "&ate=" + DIA, token)
                .andExpect(jsonPath("$.length()").value(4))
                .andExpect(jsonPath("$[3].origem").value("RH"));
        getComToken("/api/ponto/jornada?de=" + DIA + "&ate=" + DIA, token)
                .andExpect(jsonPath("$.diasComInconsistencia").value(0))
                .andExpect(jsonPath("$.trabalhadoMin").value(480));

        // Decidir de novo é conflito.
        comToken(post("/api/rh/ajustes/" + ajusteId + "/decisao"), rh.token(),
                json.writeValueAsString(Map.of("aprovado", false)))
                .andExpect(status().isConflict());
    }

    @Test
    void ajusteDeDesconsideracaoTiraAMarcacaoDoCalculoSemApagar() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "107");
        String token = tokenDoComputador(a);
        UUID duplicada = UUID.randomUUID();
        comToken(post("/api/ponto/registros"), token, lote(
                UUID.randomUUID(), "ENTRADA", as("08:00"), duplicada, "ENTRADA", as("08:01"),
                UUID.randomUUID(), "ALMOCO_INICIO", as("12:00"), UUID.randomUUID(), "ALMOCO_FIM", as("13:00"),
                UUID.randomUUID(), "SAIDA", as("17:00")));

        String pedido = comToken(post("/api/ponto/ajustes/desconsideracao"), token, json.writeValueAsString(Map.of(
                "registroId", duplicada, "justificativa", "Cliquei duas vezes")))
                .andReturn().getResponse().getContentAsString();
        getComToken("/api/rh/ajustes", rh.token())
                .andExpect(jsonPath("$[0].registroTipo").value("ENTRADA"))
                .andExpect(jsonPath("$[0].registroMomento").value(as("08:01").toString()));
        comToken(post("/api/rh/ajustes/" + JsonPath.read(pedido, "$.id") + "/decisao"), rh.token(),
                json.writeValueAsString(Map.of("aprovado", true)));

        getComToken("/api/ponto/jornada?de=" + DIA + "&ate=" + DIA, token)
                .andExpect(jsonPath("$.dias[0].ocorrencias.length()").value(0));
        getComToken("/api/ponto/registros?de=" + DIA + "&ate=" + DIA, token)
                .andExpect(jsonPath("$.length()").value(5))
                .andExpect(jsonPath("$[1].id").value(duplicada.toString()))
                .andExpect(jsonPath("$[1].desconsiderado").value(true))
                .andExpect(jsonPath("$[0].desconsiderado").value(false));
    }

    @Test
    void statusEmTempoRealMostraQuemEstaTrabalhando() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "108");
        String token = tokenDoComputador(a);
        comToken(post("/api/dispositivo/heartbeat"), token, null).andExpect(status().isOk());
        comToken(post("/api/ponto/registros"), token,
                lote(UUID.randomUUID(), "ENTRADA", Instant.now().minus(1, ChronoUnit.MINUTES)));

        getComToken("/api/rh/status", rh.token())
                .andExpect(jsonPath("$[0].estado").value("TRABALHANDO"))
                .andExpect(jsonPath("$[0].online").value(true));
    }
}
