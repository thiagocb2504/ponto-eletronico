package br.com.pontoeletronico.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/** Gate da fase 1: testes de login e cadastro passando (RF01, RF08) e perfis isolados. */
class AutenticacaoECadastroTest extends IntegracaoBase {

    @Test
    void rhFazLoginNoPainel() throws Exception {
        Rh rh = novaEmpresaComRh();

        loginPainel(rh.email(), SENHA_RH)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.perfil").value("RH"))
                .andExpect(jsonPath("$.fusoHorario").value("America/Sao_Paulo"))
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void senhaErradaRetorna401EBloqueiaApos5Tentativas() throws Exception {
        Rh rh = novaEmpresaComRh();

        for (int i = 0; i < 5; i++) {
            loginPainel(rh.email(), "senha-errada-123").andExpect(status().isUnauthorized());
        }
        loginPainel(rh.email(), SENHA_RH).andExpect(status().isTooManyRequests());
    }

    @Test
    void emailInexistenteRetornaOMesmo401() throws Exception {
        loginPainel("ninguem@empresa.test", "qualquer-senha-1")
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Credenciais inválidas"));
    }

    @Test
    void semTokenNaoAcessaNada() throws Exception {
        mvc.perform(get("/api/rh/colaboradores")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/ponto/registros?de=2026-12-01&ate=2026-12-07")).andExpect(status().isUnauthorized());
    }

    @Test
    void tokenAdulteradoERecusado() throws Exception {
        Rh rh = novaEmpresaComRh();
        String adulterado = rh.token().substring(0, rh.token().length() - 4) + "AAAA";

        getComToken("/api/rh/colaboradores", adulterado).andExpect(status().isUnauthorized());
    }

    @Test
    void rhCadastraColaboradorEListaOsDaPropriaEmpresa() throws Exception {
        Rh rh = novaEmpresaComRh();
        novoColaboradorComComputador(rh, "001");
        novoColaboradorComComputador(rh, "002");

        getComToken("/api/rh/colaboradores", rh.token())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].matricula").value("001"))
                .andExpect(jsonPath("$[0].senhaHash").doesNotExist());
    }

    @Test
    void todoColaboradorTemJornadaDe8hEm5x2MesmoQueOPedidoTragaOutra() throws Exception {
        Rh rh = novaEmpresaComRh();
        comToken(post("/api/rh/colaboradores"), rh.token(), json.writeValueAsString(Map.of(
                "nome", "Fabi", "email", "fabi-" + UUID.randomUUID() + "@x.test", "matricula", "200",
                "dataAdmissao", "2026-01-05", "cargaDiariaMinutos", 360, "diasTrabalho", "1,2,3,4,5,6")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.cargaDiariaMinutos").value(480))
                .andExpect(jsonPath("$.diasTrabalho").value("1,2,3,4,5"));
    }

    @Test
    void matriculaEEmailDuplicadosSaoConflito() throws Exception {
        Rh rh = novaEmpresaComRh();
        String corpo = json.writeValueAsString(Map.of("nome", "Ana", "email", "ana-" + UUID.randomUUID() + "@x.test",
                "matricula", "100", "dataAdmissao", "2026-01-05"));
        comToken(post("/api/rh/colaboradores"), rh.token(), corpo).andExpect(status().isCreated());
        comToken(post("/api/rh/colaboradores"), rh.token(), corpo).andExpect(status().isConflict());
    }

    @Test
    void pinFracoOuCpfInvalidoSaoRecusados() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "003");
        String url = "/api/rh/colaboradores/" + a.colaboradorId() + "/credenciais";

        comToken(put(url), rh.token(), json.writeValueAsString(Map.of("tipo", "PIN", "valor", "1111")))
                .andExpect(status().isUnprocessableEntity());
        comToken(put(url), rh.token(), json.writeValueAsString(Map.of("tipo", "CPF", "valor", "123.456.789-00")))
                .andExpect(status().isUnprocessableEntity());
        comToken(put(url), rh.token(), json.writeValueAsString(Map.of("tipo", "CPF", "valor", "529.982.247-25")))
                .andExpect(status().isNoContent());
    }

    @Test
    void colaboradorNaoAcessaEndpointsDoRh() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "004");

        getComToken("/api/rh/colaboradores", tokenDoComputador(a)).andExpect(status().isForbidden());
    }

    @Test
    void rhDeOutraEmpresaNaoEnxergaColaborador() throws Exception {
        Rh empresaA = novaEmpresaComRh();
        Rh empresaB = novaEmpresaComRh();
        Computador daEmpresaA = novoColaboradorComComputador(empresaA, "005");

        getComToken("/api/rh/colaboradores/" + daEmpresaA.colaboradorId() + "/registros?de=2026-12-01&ate=2026-12-07",
                empresaB.token()).andExpect(status().isNotFound());
        getComToken("/api/rh/colaboradores", empresaB.token()).andExpect(jsonPath("$.length()").value(0));
        comToken(put("/api/rh/colaboradores/" + daEmpresaA.colaboradorId() + "/credenciais"), empresaB.token(),
                json.writeValueAsString(Map.of("tipo", "PIN", "valor", "9876")))
                .andExpect(status().isNotFound());
    }

    @Test
    void navegadorAutorizadoEntraComPinCpfOuRg() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "006");
        comToken(put("/api/rh/colaboradores/" + a.colaboradorId() + "/credenciais"), rh.token(),
                json.writeValueAsString(Map.of("tipo", "CPF", "valor", "52998224725")));
        comToken(put("/api/rh/colaboradores/" + a.colaboradorId() + "/credenciais"), rh.token(),
                json.writeValueAsString(Map.of("tipo", "RG", "valor", "12.345.678-x")));

        loginDispositivo(a, "PIN", "4821").andExpect(status().isOk()).andExpect(jsonPath("$.perfil").value("COLABORADOR"));
        loginDispositivo(a, "CPF", "529.982.247-25").andExpect(status().isOk());
        loginDispositivo(a, "RG", "12345678X").andExpect(status().isOk());
        loginDispositivo(a, "PIN", "0000").andExpect(status().isUnauthorized());
    }

    @Test
    void trocarPinInvalidaOAntigo() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "007");
        comToken(put("/api/rh/colaboradores/" + a.colaboradorId() + "/credenciais"), rh.token(),
                json.writeValueAsString(Map.of("tipo", "PIN", "valor", "7391")))
                .andExpect(status().isNoContent());

        loginDispositivo(a, "PIN", "4821").andExpect(status().isUnauthorized());
        loginDispositivo(a, "PIN", "7391").andExpect(status().isOk());
    }

    @Test
    void tokenDeDispositivoErradoERecusado() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "008");
        Computador falso = new Computador(a.colaboradorId(), a.serial(), "token-inventado", a.pin());

        loginDispositivo(falso, "PIN", a.pin()).andExpect(status().isUnauthorized());
    }

    @Test
    void loginFacialAindaNaoDisponivel() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "009");

        loginDispositivo(a, "FACIAL", "embedding").andExpect(status().isUnprocessableEntity());
    }

    @Test
    void desligamentoBloqueiaLoginNoAgente() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "010");

        comToken(post("/api/rh/colaboradores/" + a.colaboradorId() + "/desligamento"), rh.token(),
                json.writeValueAsString(Map.of("data", "2026-11-30")))
                .andExpect(status().isNoContent());

        loginDispositivo(a, "PIN", a.pin()).andExpect(status().isUnauthorized());
    }

    /** O token continua assinado e no prazo, mas a conta não vale mais: quem estava com a tela aberta sai na hora. */
    @Test
    void desligamentoEncerraSessaoAbertaMasRecebeMarcacaoFeitaAntes() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "011");
        Computador colega = novoColaboradorComComputador(rh, "012");
        String token = tokenDoComputador(a);
        String tokenColega = tokenDoComputador(colega);
        java.time.Instant antes = java.time.Instant.now().minusSeconds(120);
        String jornada = "/api/ponto/registros?de=2026-12-01&ate=2026-12-02";
        getComToken(jornada, token).andExpect(status().isOk());

        desligar(rh, a);

        getComToken(jornada, token).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Seu acesso foi encerrado. Fale com o RH."));
        comToken(post("/api/dispositivo/heartbeat"), token, null).andExpect(status().isUnauthorized());
        getComToken(jornada, tokenColega).andExpect(status().isOk());

        Thread.sleep(5); // garante um instante posterior ao desligamento
        comToken(post("/api/ponto/registros"), token, json.writeValueAsString(Map.of("registros", java.util.List.of(
                Map.of("id", java.util.UUID.randomUUID(), "tipo", "ENTRADA", "momento", antes.toString()),
                Map.of("id", java.util.UUID.randomUUID(), "tipo", "SAIDA", "momento", java.time.Instant.now().toString())))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].situacao").value("CRIADO"))
                .andExpect(jsonPath("$[1].situacao").value("REJEITADO"));
    }

    @Test
    void gestorDesligadoPerdeOAcessoAEquipe() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador gestor = novoColaboradorComComputador(rh, "013");
        comToken(put("/api/rh/colaboradores/" + gestor.colaboradorId() + "/perfil"), rh.token(),
                json.writeValueAsString(Map.of("perfil", "GESTOR"))).andExpect(status().is2xxSuccessful());
        String token = tokenDoComputador(gestor);
        getComToken("/api/equipe/status", token).andExpect(status().isOk());

        desligar(rh, gestor);

        getComToken("/api/equipe/status", token).andExpect(status().isUnauthorized());
    }

    private void desligar(Rh rh, Computador c) throws Exception {
        String hoje = java.time.LocalDate.now(java.time.ZoneId.of("America/Sao_Paulo")).toString();
        comToken(post("/api/rh/colaboradores/" + c.colaboradorId() + "/desligamento"), rh.token(),
                json.writeValueAsString(Map.of("data", hoje))).andExpect(status().isNoContent());
    }

    @Test
    void acessosFicamNoLogDeAuditoria() throws Exception {
        Rh rh = novaEmpresaComRh();
        getComToken("/api/rh/colaboradores", rh.token());

        String hoje = java.time.LocalDate.now(java.time.ZoneId.of("America/Sao_Paulo")).toString();
        String resposta = getComToken("/api/rh/auditoria?de=" + hoje + "&ate=" + hoje, rh.token())
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        java.util.List<String> acoes = JsonPath.read(resposta, "$[*].acao");
        assertThat(acoes).contains("POST /api/auth/login", "GET /api/rh/colaboradores");
        java.util.List<String> nomes = JsonPath.read(resposta, "$[*].usuarioNome");
        assertThat(nomes).contains("RH");
    }

    @Test
    void corpoInvalidoRetorna400() throws Exception {
        Rh rh = novaEmpresaComRh();
        comToken(post("/api/rh/colaboradores"), rh.token(), json.writeValueAsString(Map.of("nome", "")))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
    }
}
