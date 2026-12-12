package br.com.pontoeletronico.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.Test;

/**
 * Fase 7 (primeira parte): calendário, férias e atestados, fechamento com "de acordo", comprovante (NSR),
 * primeiro acesso com PIN criado pelo colaborador, perfil de gestor, lembretes e exportação para a folha.
 */
class Fase7Test extends IntegracaoBase {

    static final ZoneId SP = ZoneId.of("America/Sao_Paulo");
    /** Sexta-feira, feriado nacional (Consciência Negra). */
    static final LocalDate CONSCIENCIA_NEGRA = LocalDate.of(2026, 11, 20);
    static final LocalDate SEG = LocalDate.of(2026, 11, 23);
    static final LocalDate TER = SEG.plusDays(1);
    static final LocalDate SEX = SEG.plusDays(4);

    static Instant as(LocalDate dia, String hora) {
        return dia.atTime(LocalTime.parse(hora)).atZone(SP).toInstant();
    }

    String corpo(Object... pares) throws Exception {
        Map<String, Object> mapa = new java.util.LinkedHashMap<>();
        for (int i = 0; i < pares.length; i += 2) {
            mapa.put((String) pares[i], pares[i + 1]);
        }
        return json.writeValueAsString(mapa);
    }

    String bater(String token, String tipo, Instant momento) throws Exception {
        UUID id = UUID.randomUUID();
        comToken(post("/api/ponto/registros"), token, json.writeValueAsString(Map.of("registros",
                List.of(Map.of("id", id, "tipo", tipo, "momento", momento.toString())))))
                .andExpect(status().isOk());
        return id.toString();
    }

    String jornadaDoDia(String token, LocalDate dia) throws Exception {
        return getComToken("/api/ponto/jornada?de=" + dia + "&ate=" + dia, token)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    // ---- 1. Feriados ----

    @Test
    void feriadoNacionalEMunicipalTiramAFalta() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "700");
        String token = tokenDoComputador(a);

        assertThat((String) JsonPath.read(jornadaDoDia(token, CONSCIENCIA_NEGRA), "$.dias[0].tipoDia")).isEqualTo("FERIADO");
        assertThat((Integer) JsonPath.read(jornadaDoDia(token, CONSCIENCIA_NEGRA), "$.faltas")).isZero();
        assertThat((Integer) JsonPath.read(jornadaDoDia(token, SEX), "$.faltas")).isEqualTo(1);

        String criado = comToken(post("/api/rh/feriados"), rh.token(),
                corpo("data", SEX.toString(), "nome", "Aniversário da cidade", "abrangencia", "MUNICIPAL"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String dia = jornadaDoDia(token, SEX);
        assertThat((String) JsonPath.read(dia, "$.dias[0].descricaoDia")).isEqualTo("Aniversário da cidade");
        assertThat((Integer) JsonPath.read(dia, "$.faltas")).isZero();

        // Feriado nacional não pode ser duplicado; o calendário lista nacionais e sugestões.
        comToken(post("/api/rh/feriados"), rh.token(),
                corpo("data", CONSCIENCIA_NEGRA.toString(), "nome", "x", "abrangencia", "EMPRESA"))
                .andExpect(status().isConflict());
        getComToken("/api/ponto/calendario?ano=2026", token)
                .andExpect(jsonPath("$.feriados[?(@.abrangencia == 'NACIONAL')]", Matchers.hasSize(10)))
                .andExpect(jsonPath("$.sugestoes[*].nome", Matchers.hasItem("Corpus Christi")));

        // Outra empresa não remove o feriado desta.
        Rh outra = novaEmpresaComRh();
        String id = JsonPath.read(criado, "$.id");
        comToken(delete("/api/rh/feriados/" + id), outra.token(), null).andExpect(status().isNotFound());
        comToken(delete("/api/rh/feriados/" + id), rh.token(), null).andExpect(status().isNoContent());
    }

    // ---- 2. Férias, atestados e abonos ----

    @Test
    void feriasPedidasEAprovadasViramDiasSemFalta() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "710");
        String token = tokenDoComputador(a);

        String pedido = comToken(post("/api/ponto/ausencias"), token,
                corpo("tipo", "FERIAS", "inicio", SEG.toString(), "fim", TER.toString(), "motivo", "Férias combinadas"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDENTE"))
                .andReturn().getResponse().getContentAsString();
        String id = JsonPath.read(pedido, "$.id");

        // Sobreposição é recusada; abono em horas só num dia.
        comToken(post("/api/ponto/ausencias"), token,
                corpo("tipo", "ATESTADO", "inicio", TER.toString(), "fim", TER.toString(), "motivo", "x"))
                .andExpect(status().isConflict());
        comToken(post("/api/ponto/ausencias"), token,
                corpo("tipo", "ABONO", "inicio", SEX.toString(), "fim", SEX.plusDays(1).toString(), "minutos", 60,
                        "motivo", "Consulta"))
                .andExpect(status().isUnprocessableEntity());

        // Pendente ainda conta como falta; aprovada, não.
        assertThat((Integer) JsonPath.read(jornadaDoDia(token, SEG), "$.faltas")).isEqualTo(1);
        getComToken("/api/equipe/ausencias", rh.token()).andExpect(jsonPath("$[*].id", Matchers.hasItem(id)));
        comToken(post("/api/equipe/ausencias/" + id + "/decisao"), rh.token(), corpo("aprovado", true))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("APROVADA"));
        String dia = jornadaDoDia(token, SEG);
        assertThat((Integer) JsonPath.read(dia, "$.faltas")).isZero();
        assertThat((String) JsonPath.read(dia, "$.dias[0].tipoDia")).isEqualTo("FERIAS");

        // Abono de 2 h na sexta: jornada prevista cai para 6 h.
        comToken(post("/api/equipe/ausencias"), rh.token(), json.writeValueAsString(Map.of("colaboradorId", a.colaboradorId(),
                "ausencia", Map.of("tipo", "ABONO", "inicio", SEX.toString(), "fim", SEX.toString(), "minutos", 120,
                        "motivo", "Consulta médica"))))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("APROVADA"));
        bater(token, "ENTRADA", as(SEX, "08:00"));
        bater(token, "SAIDA", as(SEX, "14:00"));
        String sexta = jornadaDoDia(token, SEX);
        assertThat((Integer) JsonPath.read(sexta, "$.dias[0].previstoMin")).isEqualTo(360);
        assertThat((Integer) JsonPath.read(sexta, "$.saldoMin")).isZero();

        // Outra empresa não decide nem vê.
        Rh outra = novaEmpresaComRh();
        comToken(post("/api/equipe/ausencias/" + id + "/cancelamento"), outra.token(), null).andExpect(status().isNotFound());
    }

    // ---- 3. Fechamento do mês com "de acordo" ----

    @Test
    void fechamentoTravaOMesEColaboradorRespondeDeAcordo() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "720");
        String token = tokenDoComputador(a);
        bater(token, "ENTRADA", as(SEG, "08:00"));
        bater(token, "SAIDA", as(SEG, "17:00"));

        // Mês corrente não fecha.
        comToken(post("/api/rh/fechamentos"), rh.token(),
                corpo("competencia", java.time.YearMonth.now(SP).toString(), "colaboradores", List.of()))
                .andExpect(status().isUnprocessableEntity());

        getComToken("/api/rh/fechamentos?competencia=2026-11", rh.token())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].fechamento").doesNotExist())
                .andExpect(jsonPath("$[0].pendencias", Matchers.hasSize(0)));
        comToken(post("/api/rh/fechamentos"), rh.token(), corpo("competencia", "2026-11", "colaboradores", List.of()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].fechado").value(true));

        String meus = getComToken("/api/ponto/fechamentos", token).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].competencia").value("2026-11-01"))
                .andExpect(jsonPath("$[0].situacao").value("AGUARDANDO"))
                .andReturn().getResponse().getContentAsString();
        String fechamentoId = JsonPath.read(meus, "$[0].id");

        // Mês fechado trava ajuste e ausência.
        comToken(post("/api/ponto/ajustes/inclusao"), token,
                corpo("tipo", "ENTRADA", "momento", as(TER, "08:00").toString(), "justificativa", "Esqueci"))
                .andExpect(status().isConflict());
        comToken(post("/api/ponto/ausencias"), token,
                corpo("tipo", "ATESTADO", "inicio", TER.toString(), "fim", TER.toString(), "motivo", "x"))
                .andExpect(status().isConflict());

        // Contestar exige motivo; depois de corrigido, "de acordo".
        comToken(post("/api/ponto/fechamentos/" + fechamentoId + "/resposta"), token, corpo("deAcordo", false))
                .andExpect(status().isUnprocessableEntity());
        comToken(post("/api/ponto/fechamentos/" + fechamentoId + "/resposta"), token,
                corpo("deAcordo", false, "contestacao", "Na terça eu trabalhei"))
                .andExpect(jsonPath("$.situacao").value("CONTESTADO"));

        // RH reabre, o ajuste entra, fecha de novo e o colaborador concorda.
        Rh outra = novaEmpresaComRh();
        comToken(post("/api/rh/fechamentos/" + fechamentoId + "/reabertura"), outra.token(), corpo("motivo", "x"))
                .andExpect(status().isNotFound());
        comToken(post("/api/rh/fechamentos/" + fechamentoId + "/reabertura"), rh.token(), corpo("motivo", "Contestação"))
                .andExpect(status().isNoContent());
        comToken(post("/api/ponto/ajustes/inclusao"), token,
                corpo("tipo", "ENTRADA", "momento", as(TER, "08:00").toString(), "justificativa", "Esqueci"))
                .andExpect(status().isCreated());
        comToken(post("/api/rh/fechamentos"), rh.token(), corpo("competencia", "2026-11", "colaboradores", List.of(a.colaboradorId())))
                .andExpect(jsonPath("$[0].fechado").value(true));
        String novo = JsonPath.read(getComToken("/api/ponto/fechamentos", token).andReturn().getResponse().getContentAsString(), "$[0].id");
        comToken(post("/api/ponto/fechamentos/" + novo + "/resposta"), token, corpo("deAcordo", true))
                .andExpect(jsonPath("$.situacao").value("DE_ACORDO"));
        getComToken("/api/ponto/acesso", token).andExpect(jsonPath("$.bancoDeHorasMin").isNumber());
    }

    // ---- 4. Comprovante (NSR sequencial por empresa) ----

    @Test
    void cadaMarcacaoGanhaComprovanteComNsrSequencial() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "730");
        Computador b = novoColaboradorComComputador(rh, "731");
        String ta = tokenDoComputador(a);
        String tb = tokenDoComputador(b);
        String r1 = bater(ta, "ENTRADA", as(SEG, "08:00"));
        String r2 = bater(tb, "ENTRADA", as(SEG, "08:05"));

        // NSR 1 é a identificação do empregador (AFD tipo 2, gravada antes da primeira marcação).
        getComToken("/api/ponto/comprovantes/" + r1, ta).andExpect(status().isOk())
                .andExpect(jsonPath("$.nsr").value(2))
                .andExpect(jsonPath("$.tipo").value("ENTRADA"))
                .andExpect(jsonPath("$.codigo").value(Matchers.matchesPattern("[0-9A-F]{4}(-[0-9A-F]{4}){4}")));
        getComToken("/api/ponto/comprovantes/" + r2, tb).andExpect(jsonPath("$.nsr").value(3));
        // Ninguém vê o comprovante de outra pessoa; o RH da empresa vê.
        getComToken("/api/ponto/comprovantes/" + r2, ta).andExpect(status().isNotFound());
        getComToken("/api/equipe/comprovantes/" + r2, rh.token()).andExpect(jsonPath("$.nsr").value(3));
        getComToken("/api/equipe/comprovantes/" + r2, novaEmpresaComRh().token()).andExpect(status().isNotFound());
        getComToken("/api/ponto/registros?de=" + SEG + "&ate=" + SEG, ta).andExpect(jsonPath("$[0].nsr").value(2));
    }

    // ---- 5. Primeiro acesso e PIN pelo colaborador ----

    @Test
    void primeiroAcessoComCodigoDoRhCriaOProprioPin() throws Exception {
        Rh rh = novaEmpresaComRh();
        String criado = comToken(post("/api/rh/colaboradores"), rh.token(), corpo("nome", "Nova Pessoa",
                "email", "nova-" + UUID.randomUUID() + "@empresa.test", "matricula", "740", "dataAdmissao", "2026-01-05"))
                .andReturn().getResponse().getContentAsString();
        UUID id = UUID.fromString(JsonPath.read(criado, "$.id"));
        String serial = "SERIAL-" + UUID.randomUUID();
        String disp = comToken(post("/api/rh/dispositivos"), rh.token(),
                corpo("colaboradorId", id, "sistema", "WINDOWS", "serial", serial)).andReturn().getResponse().getContentAsString();
        String tokenDisp = JsonPath.read(disp, "$.tokenDispositivo");

        String codigo = JsonPath.read(comToken(post("/api/rh/colaboradores/" + id + "/codigo-acesso"), rh.token(), null)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.codigo");
        assertThat(codigo).matches("\\d{8}");

        String errado = codigo.equals("00000000") ? "11111111" : "00000000";
        mvc.perform(post("/api/auth/primeiro-acesso").contentType("application/json")
                        .content(corpo("serial", serial, "tokenDispositivo", tokenDisp, "codigo", errado, "novoPin", "7392")))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/primeiro-acesso").contentType("application/json")
                        .content(corpo("serial", serial, "tokenDispositivo", tokenDisp, "codigo", codigo, "novoPin", "1111")))
                .andExpect(status().isUnprocessableEntity());
        String sessao = mvc.perform(post("/api/auth/primeiro-acesso").contentType("application/json")
                        .content(corpo("serial", serial, "tokenDispositivo", tokenDisp, "codigo", codigo, "novoPin", "7392")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.dispositivoId").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        // Código é de uso único.
        mvc.perform(post("/api/auth/primeiro-acesso").contentType("application/json")
                        .content(corpo("serial", serial, "tokenDispositivo", tokenDisp, "codigo", codigo, "novoPin", "8463")))
                .andExpect(status().isUnauthorized());

        Computador c = new Computador(id, serial, tokenDisp, "7392");
        loginDispositivo(c, "PIN", "7392").andExpect(status().isOk());

        // Trocar o PIN exige o atual.
        String token = JsonPath.read(sessao, "$.token");
        comToken(put("/api/ponto/pin"), token, corpo("pinAtual", "0000", "novoPin", "5180")).andExpect(status().isForbidden());
        comToken(put("/api/ponto/pin"), token, corpo("pinAtual", "7392", "novoPin", "5180")).andExpect(status().isNoContent());
        loginDispositivo(c, "PIN", "5180").andExpect(status().isOk());
        getComToken("/api/ponto/acesso", token).andExpect(jsonPath("$.temPin").value(true));
    }

    // ---- 6. Gestor de equipe ----

    @Test
    void gestorVeEAprovaSoAPropriaEquipe() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador membro = novoColaboradorComComputador(rh, "750");
        Computador fora = novoColaboradorComComputador(rh, "751");
        String emailGestor = "gestor-" + UUID.randomUUID() + "@empresa.test";
        String g = comToken(post("/api/rh/colaboradores"), rh.token(), corpo("nome", "Gestora", "email", emailGestor,
                "senha", "senha-da-gestora", "matricula", "752", "dataAdmissao", "2026-01-05"))
                .andReturn().getResponse().getContentAsString();
        String gestorId = JsonPath.read(g, "$.id");

        // Só quem tem perfil GESTOR pode gerenciar.
        comToken(put("/api/rh/colaboradores/" + membro.colaboradorId() + "/gestor"), rh.token(), corpo("gestorId", gestorId))
                .andExpect(status().isUnprocessableEntity());
        comToken(put("/api/rh/colaboradores/" + gestorId + "/perfil"), rh.token(), corpo("perfil", "GESTOR"))
                .andExpect(status().isNoContent());
        comToken(put("/api/rh/colaboradores/" + membro.colaboradorId() + "/gestor"), rh.token(), corpo("gestorId", gestorId))
                .andExpect(status().isNoContent());

        String tokenGestor = JsonPath.read(loginPainel(emailGestor, "senha-da-gestora").andReturn().getResponse().getContentAsString(), "$.token");
        getComToken("/api/equipe/status", tokenGestor)
                .andExpect(jsonPath("$", Matchers.hasSize(1)))
                .andExpect(jsonPath("$[0].colaboradorId").value(membro.colaboradorId().toString()));
        getComToken("/api/equipe/colaboradores/" + fora.colaboradorId() + "/jornada?de=" + SEG + "&ate=" + SEG, tokenGestor)
                .andExpect(status().isNotFound());
        getComToken("/api/rh/colaboradores", tokenGestor).andExpect(status().isForbidden());
        getComToken("/api/equipe/status", tokenDoComputador(membro)).andExpect(status().isForbidden());

        // Pedidos: decide o do membro; o de fora nem aparece.
        String pm = comToken(post("/api/ponto/ausencias"), tokenDoComputador(membro),
                corpo("tipo", "ATESTADO", "inicio", SEG.toString(), "fim", SEG.toString(), "motivo", "Gripe"))
                .andReturn().getResponse().getContentAsString();
        String pf = comToken(post("/api/ponto/ausencias"), tokenDoComputador(fora),
                corpo("tipo", "ATESTADO", "inicio", SEG.toString(), "fim", SEG.toString(), "motivo", "Gripe"))
                .andReturn().getResponse().getContentAsString();
        getComToken("/api/equipe/ausencias", tokenGestor).andExpect(jsonPath("$", Matchers.hasSize(1)));
        comToken(post("/api/equipe/ausencias/" + JsonPath.read(pf, "$.id") + "/decisao"), tokenGestor, corpo("aprovado", true))
                .andExpect(status().isNotFound());
        comToken(post("/api/equipe/ausencias/" + JsonPath.read(pm, "$.id") + "/decisao"), tokenGestor, corpo("aprovado", true))
                .andExpect(status().isOk());

        // Gestor com equipe não perde o perfil sem antes mudar o gestor da equipe; RH não muda o próprio perfil.
        comToken(put("/api/rh/colaboradores/" + gestorId + "/perfil"), rh.token(), corpo("perfil", "COLABORADOR"))
                .andExpect(status().isConflict());
        // Ciclo: o gestor não pode ficar subordinado a alguém da própria equipe.
        comToken(put("/api/rh/colaboradores/" + membro.colaboradorId() + "/perfil"), rh.token(), corpo("perfil", "GESTOR"));
        comToken(put("/api/rh/colaboradores/" + gestorId + "/gestor"), rh.token(), corpo("gestorId", membro.colaboradorId()))
                .andExpect(status().isUnprocessableEntity());
    }

    // ---- 7. Lembretes e 8. folha ----

    @Test
    void pendenciasEFolhaDePagamento() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "760");
        String token = tokenDoComputador(a);
        bater(token, "ENTRADA", as(SEG, "08:00"));
        bater(token, "ALMOCO_INICIO", as(SEG, "12:00"));
        bater(token, "ALMOCO_FIM", as(SEG, "13:00"));
        bater(token, "SAIDA", as(SEG, "19:00")); // 2 h extras
        bater(token, "ENTRADA", as(CONSCIENCIA_NEGRA, "09:00"));
        bater(token, "SAIDA", as(CONSCIENCIA_NEGRA, "12:00")); // feriado: 3 h a 100%

        getComToken("/api/equipe/pendencias", rh.token()).andExpect(status().isOk());

        byte[] csv = getComToken("/api/rh/folha?competencia=2026-11", rh.token())
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        String texto = new String(csv, StandardCharsets.UTF_8);
        assertThat(texto).startsWith("﻿Matrícula;Nome;Competência");
        String linha = texto.lines().filter(l -> l.startsWith("760;")).findFirst().orElseThrow();
        String[] campos = linha.split(";");
        assertThat(campos[2]).isEqualTo("11/2026");
        assertThat(campos[3]).isEqualTo("PRÉVIA");
        assertThat(campos[6]).isEqualTo("02:00"); // extras 50%
        assertThat(campos[7]).isEqualTo("03:00"); // extras 100% (feriado)

        Rh outra = novaEmpresaComRh();
        String deOutra = new String(getComToken("/api/rh/folha?competencia=2026-11", outra.token())
                .andReturn().getResponse().getContentAsByteArray(), StandardCharsets.UTF_8);
        assertThat(deOutra).doesNotContain("760;");
    }

    @Test
    void computadorAceitaOsNovosSistemasOperacionais() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "770");
        for (String sistema : List.of("MACOS", "WINDOWS_10", "CHROMEOS", "DEBIAN")) {
            comToken(post("/api/rh/dispositivos"), rh.token(), corpo("colaboradorId", a.colaboradorId(), "sistema", sistema,
                    "serial", "SERIAL-" + UUID.randomUUID())).andExpect(status().isCreated()).andExpect(jsonPath("$.dispositivo.sistema").value(sistema));
        }
        comToken(post("/api/rh/dispositivos"), rh.token(), corpo("colaboradorId", a.colaboradorId(), "sistema", "BEOS",
                "serial", "SERIAL-" + UUID.randomUUID())).andExpect(status().is4xxClientError());
    }
}
