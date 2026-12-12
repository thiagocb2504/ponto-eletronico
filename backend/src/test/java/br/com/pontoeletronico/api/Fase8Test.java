package br.com.pontoeletronico.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.pontoeletronico.rep.Afd;
import com.jayway.jsonpath.JsonPath;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.Test;

/** Fase 8: CPF cifrado, comprovante e arquivos da Portaria 671 (AFD, AEJ), escalas e ponto pelo celular. */
@SuppressWarnings("unchecked")
class Fase8Test extends IntegracaoBase {

    static final ZoneId SP = ZoneId.of("America/Sao_Paulo");
    static final String CPF = "52998224725";

    String corpo(Object... pares) throws Exception {
        Map<String, Object> mapa = new LinkedHashMap<>();
        for (int i = 0; i < pares.length; i += 2) {
            mapa.put((String) pares[i], pares[i + 1]);
        }
        return json.writeValueAsString(mapa);
    }

    String bater(String token, String tipo, Instant momento, Map<String, Object> extra) throws Exception {
        UUID id = UUID.randomUUID();
        Map<String, Object> registro = new HashMap<>(Map.of("id", id, "tipo", tipo, "momento", momento.toString()));
        registro.putAll(extra);
        comToken(post("/api/ponto/registros"), token, json.writeValueAsString(Map.of("registros", List.of(registro))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].situacao").value("CRIADO"));
        return id.toString();
    }

    Map<String, String> unzip(byte[] zip) throws Exception {
        Map<String, String> arquivos = new HashMap<>();
        try (ZipInputStream in = new ZipInputStream(new ByteArrayInputStream(zip))) {
            for (ZipEntry e; (e = in.getNextEntry()) != null; ) {
                arquivos.put(e.getName(), new String(in.readAllBytes(), StandardCharsets.ISO_8859_1));
            }
        }
        return arquivos;
    }

    @Test
    void cpfComprovanteEAfdComHashEncadeado() throws Exception {
        Rh rh = novaEmpresaComRh();
        comToken(put("/api/rh/empresa"), rh.token(), corpo("localPrestacao", "Rua das Flores, 10 - Centro"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.localPrestacao").value("Rua das Flores, 10 - Centro"));
        getComToken("/api/rh/rep/situacao", rh.token())
                .andExpect(jsonPath("$.inpiInformado").value(true))
                .andExpect(jsonPath("$.certificadoConfigurado").value(false))
                .andExpect(jsonPath("$.pendencias", Matchers.hasItem(Matchers.containsString("Certificado"))));

        Computador a = novoColaboradorComComputador(rh, "800");
        comToken(put("/api/rh/colaboradores/" + a.colaboradorId() + "/credenciais"), rh.token(),
                corpo("tipo", "CPF", "valor", "529.982.247-25")).andExpect(status().isNoContent());
        getComToken("/api/rh/colaboradores", rh.token())
                .andExpect(jsonPath("$[?(@.matricula == '800')].temCpf").value(Matchers.contains(true)));
        String token = tokenDoComputador(a);
        Instant agora = Instant.now().truncatedTo(ChronoUnit.MINUTES);
        String r1 = bater(token, "ENTRADA", agora.minusSeconds(3600), Map.of("offline", true));
        String r2 = bater(token, "ALMOCO_INICIO", agora.minusSeconds(60), Map.of());

        String comprovante = getComToken("/api/ponto/comprovantes/" + r2, token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cpf").value("529.982.247-25"))
                .andExpect(jsonPath("$.inpi").value("12345678901234567"))
                .andExpect(jsonPath("$.localPrestacao").value("Rua das Flores, 10 - Centro"))
                .andReturn().getResponse().getContentAsString();
        String hash2 = JsonPath.read(comprovante, "$.hash");
        assertThat(hash2).hasSize(64);
        byte[] pdf = getComToken("/api/ponto/comprovantes/" + r2 + "/pdf", token)
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "application/pdf"))
                .andExpect(header().string("X-Assinado", "false"))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(new String(pdf, 0, 5, StandardCharsets.US_ASCII)).isEqualTo("%PDF-");

        // Outra empresa não vê o comprovante nem gera AFD desta.
        Rh outra = novaEmpresaComRh();
        getComToken("/api/equipe/comprovantes/" + r2, outra.token()).andExpect(status().isNotFound());

        LocalDate hoje = LocalDate.now(SP);
        byte[] zip = getComToken("/api/rh/rep/afd?de=" + hoje.minusDays(1) + "&ate=" + hoje, rh.token())
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        Map<String, String> arquivos = unzip(zip);
        String cnpj = empresas.findById(rh.empresaId()).orElseThrow().getCnpj();
        String nome = "AFD12345678901234567" + cnpj + "REP_P.txt";
        assertThat(arquivos).containsKeys(nome, "LEIA-ME.txt");
        List<String> linhas = List.of(arquivos.get(nome).split("\r\n"));
        // Cabeçalho, tipo 2 (empresa), tipo 5 (CPF definido), duas marcações tipo 7, trailer e assinatura.
        assertThat(linhas).extracting(l -> l.length() > 9 ? l.charAt(9) : '?')
                .containsSubsequence('1', '2', '5', '7', '7');
        List<String> tipo7 = linhas.stream().filter(l -> l.length() == 137 && l.charAt(9) == '7').toList();
        assertThat(tipo7).hasSize(2);
        assertThat(tipo7.get(0).substring(34, 46)).isEqualTo("0" + CPF);
        assertThat(tipo7.get(0).charAt(72)).isEqualTo('1'); // veio da fila off-line
        assertThat(tipo7.get(1).charAt(72)).isEqualTo('0');
        // O hash da 2ª marcação encadeia com o da 1ª: recalculado a partir das linhas do próprio arquivo.
        String h1 = tipo7.get(0).substring(73);
        assertThat(Leiauteiro.sha256(tipo7.get(1).substring(0, 73) + h1)).isEqualTo(tipo7.get(1).substring(73));
        assertThat(tipo7.get(1).substring(73)).isEqualTo(hash2);
        assertThat(linhas.get(linhas.size() - 1).trim()).isEqualTo("ASSINATURA_DIGITAL_EM_ARQUIVO_P7S");
        assertThat(r1).isNotBlank();

        comToken(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(
                "/api/rh/rep/afd?de=" + hoje + "&ate=" + hoje), token, null).andExpect(status().isForbidden());

        byte[] aej = getComToken("/api/rh/rep/aej?de=" + hoje.minusDays(1) + "&ate=" + hoje, rh.token())
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        String textoAej = unzip(aej).entrySet().stream().filter(e -> e.getKey().startsWith("AEJ_"))
                .findFirst().orElseThrow().getValue();
        assertThat(textoAej).startsWith("01|1|" + cnpj + "|").contains("\r\n03|1|" + CPF + "|Colaborador 800\r\n")
                .contains("|E|1|O|PADRAO_8H_5X2-").contains("\r\n99|1|1|1|");
    }

    /** Acesso ao cálculo do hash sem expor o helper do pacote rep. */
    static final class Leiauteiro {
        static String sha256(String s) {
            return br.com.pontoeletronico.rep.Leiaute.sha256(s);
        }
    }

    @Test
    void escalaSeisPorUmPassaAValerAPartirDaData() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "810");
        String token = tokenDoComputador(a);
        LocalDate sabado = LocalDate.of(2026, 11, 28);
        LocalDate segundaAntes = LocalDate.of(2026, 11, 16);

        getComToken("/api/rh/escalas", rh.token())
                .andExpect(jsonPath("$[*].escala", Matchers.hasItems("PADRAO_8H_5X2", "DOZE_POR_TRINTA_E_SEIS")));
        comToken(put("/api/rh/colaboradores/" + a.colaboradorId() + "/escala"), rh.token(),
                corpo("escala", "DOZE_POR_TRINTA_E_SEIS", "vigenteDesde", "2026-11-23"))
                .andExpect(status().isUnprocessableEntity());
        comToken(put("/api/rh/colaboradores/" + a.colaboradorId() + "/escala"), rh.token(),
                corpo("escala", "SEIS_POR_UM", "vigenteDesde", "2026-11-23"))
                .andExpect(status().isNoContent());

        getComToken("/api/ponto/jornada?de=" + sabado + "&ate=" + sabado, token)
                .andExpect(jsonPath("$.dias[0].previstoMin").value(440))
                .andExpect(jsonPath("$.faltas").value(1));
        // Antes da troca continua a 8 h 5x2.
        getComToken("/api/ponto/jornada?de=" + segundaAntes + "&ate=" + segundaAntes, token)
                .andExpect(jsonPath("$.dias[0].previstoMin").value(480));
        getComToken("/api/rh/colaboradores/" + a.colaboradorId() + "/escalas", rh.token())
                .andExpect(jsonPath("$[*].escala", Matchers.contains("PADRAO_8H_5X2", "SEIS_POR_UM")));
        getComToken("/api/ponto/acesso", token).andExpect(jsonPath("$.escala").value("SEIS_POR_UM"))
                .andExpect(jsonPath("$.cargaDiariaMinutos").value(440));

        Rh outra = novaEmpresaComRh();
        comToken(put("/api/rh/colaboradores/" + a.colaboradorId() + "/escala"), outra.token(),
                corpo("escala", "MEIO_PERIODO_4H")).andExpect(status().isNotFound());
        getComToken("/api/rh/colaboradores/" + a.colaboradorId() + "/escalas", outra.token())
                .andExpect(status().isNotFound());
    }

    @Test
    void pontoPeloCelularSoParaQuemORhLiberaESinalizaForaDaArea() throws Exception {
        Rh rh = novaEmpresaComRh();
        String email = "cel-" + UUID.randomUUID() + "@empresa.test";
        String criado = comToken(post("/api/rh/colaboradores"), rh.token(), corpo("nome", "Vendedora Externa",
                "email", email, "senha", "senha-do-celular-1", "matricula", "820", "dataAdmissao", "2026-01-05"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String id = JsonPath.read(criado, "$.id");
        String token = JsonPath.read(loginPainel(email, "senha-do-celular-1").andReturn().getResponse()
                .getContentAsString(), "$.token");
        Instant agora = Instant.now();
        Map<String, Object> naEmpresa = Map.of("localizacao", Map.of("latitude", -23.561, "longitude", -46.656,
                "precisao", 25));
        Map<String, Object> longe = Map.of("localizacao", Map.of("latitude", -22.906, "longitude", -43.172,
                "precisao", 25));

        // Sem liberação: só consulta.
        comToken(post("/api/ponto/registros"), token, json.writeValueAsString(Map.of("registros", List.of(Map.of(
                "id", UUID.randomUUID(), "tipo", "ENTRADA", "momento", agora.toString())))))
                .andExpect(status().isForbidden());

        comToken(put("/api/rh/colaboradores/" + id + "/celular"), rh.token(),
                corpo("liberado", true, "latitude", -23.5613, "longitude", -46.6565, "raioM", 300, "nome", "Matriz"))
                .andExpect(status().isNoContent());
        Rh outra = novaEmpresaComRh();
        comToken(put("/api/rh/colaboradores/" + id + "/celular"), outra.token(), corpo("liberado", false))
                .andExpect(status().isNotFound());
        getComToken("/api/ponto/acesso", token).andExpect(jsonPath("$.pontoCelular").value(true))
                .andExpect(jsonPath("$.areaNome").value("Matriz"));

        String dentro = bater(token, "ENTRADA", agora.minusSeconds(120), naEmpresa);
        String fora = bater(token, "SAIDA", agora.minusSeconds(60), longe);
        LocalDate hoje = LocalDate.now(SP);
        getComToken("/api/ponto/registros?de=" + hoje.minusDays(1) + "&ate=" + hoje, token)
                .andExpect(jsonPath("$[?(@.id == '" + dentro + "')].foraDaArea").value(Matchers.contains(false)))
                .andExpect(jsonPath("$[?(@.id == '" + fora + "')].foraDaArea").value(Matchers.contains(true)))
                .andExpect(jsonPath("$[?(@.id == '" + fora + "')].origem").value(Matchers.contains("CELULAR")));

        comToken(put("/api/rh/colaboradores/" + id + "/celular"), rh.token(), corpo("liberado", false))
                .andExpect(status().isNoContent());
        comToken(post("/api/ponto/registros"), token, json.writeValueAsString(Map.of("registros", List.of(Map.of(
                "id", UUID.randomUUID(), "tipo", "ENTRADA", "momento", agora.toString())))))
                .andExpect(status().isForbidden());
        assertThat(LocalTime.now()).isNotNull();
        assertThat(Afd.VERSAO).isEqualTo("004");
    }

    @Test
    void titularBaixaOsDadosFazPedidoEORhResponde() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador a = novoColaboradorComComputador(rh, "830");
        comToken(put("/api/rh/colaboradores/" + a.colaboradorId() + "/credenciais"), rh.token(),
                corpo("tipo", "CPF", "valor", CPF)).andExpect(status().isNoContent());
        String token = tokenDoComputador(a);
        bater(token, "ENTRADA", Instant.now().minusSeconds(60), Map.of());

        // Termos: precisa aceitar a versão vigente; versão velha é recusada.
        String termos = getComToken("/api/conta/termos", token).andExpect(jsonPath("$.aceito").value(false))
                .andReturn().getResponse().getContentAsString();
        String versao = JsonPath.read(termos, "$.versao");
        comToken(post("/api/conta/termos"), token, corpo("versao", "1999-01-01")).andExpect(status().isConflict());
        comToken(post("/api/conta/termos"), token, corpo("versao", versao)).andExpect(jsonPath("$.aceito").value(true));

        String dados = getComToken("/api/conta/meus-dados", token)
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", Matchers.containsString("application/json")))
                .andReturn().getResponse().getContentAsString();
        assertThat((String) JsonPath.read(dados, "$.colaborador.cpf")).isEqualTo(CPF);
        assertThat((List<?>) JsonPath.read(dados, "$.colaborador.marcacoes")).hasSize(1);
        assertThat((List<?>) JsonPath.read(dados, "$.aceitesDosTermos")).hasSize(1);
        assertThat(dados).doesNotContain("valorHash").doesNotContain("$argon2").doesNotContain("template");

        String pedido = comToken(post("/api/conta/pedidos-lgpd"), token,
                corpo("tipo", "CORRECAO", "descricao", "Meu cargo está errado"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.situacao").value("ABERTA"))
                .andReturn().getResponse().getContentAsString();
        String id = JsonPath.read(pedido, "$.id");
        Instant criada = Instant.parse(JsonPath.read(pedido, "$.criadaEm"));
        Instant prazo = Instant.parse(JsonPath.read(pedido, "$.prazo"));
        assertThat(java.time.Duration.between(criada, prazo).toDays()).isEqualTo(15);

        // Colaborador não responde; outra empresa não vê; o RH responde uma vez só.
        comToken(post("/api/rh/pedidos-lgpd/" + id + "/resposta"), token, corpo("atendida", true, "resposta", "x"))
                .andExpect(status().isForbidden());
        Rh outra = novaEmpresaComRh();
        getComToken("/api/rh/pedidos-lgpd", outra.token()).andExpect(jsonPath("$", Matchers.hasSize(0)));
        comToken(post("/api/rh/pedidos-lgpd/" + id + "/resposta"), outra.token(), corpo("atendida", true, "resposta", "x"))
                .andExpect(status().isNotFound());
        getComToken("/api/rh/pedidos-lgpd", rh.token()).andExpect(jsonPath("$[0].nome").value("Colaborador 830"));
        comToken(post("/api/rh/pedidos-lgpd/" + id + "/resposta"), rh.token(),
                corpo("atendida", true, "resposta", "Cargo corrigido para Analista."))
                .andExpect(jsonPath("$.situacao").value("ATENDIDA"));
        comToken(post("/api/rh/pedidos-lgpd/" + id + "/resposta"), rh.token(),
                corpo("atendida", false, "resposta", "de novo")).andExpect(status().isConflict());
        getComToken("/api/conta/pedidos-lgpd", token)
                .andExpect(jsonPath("$[0].resposta").value("Cargo corrigido para Analista."));
    }

    @Test
    void importacaoPorPlanilhaSimulaEGravaTudoOuNada() throws Exception {
        Rh rh = novaEmpresaComRh();
        String sufixo = UUID.randomUUID().toString().substring(0, 8);
        String comErro = "\uFEFFNome;E-mail;Matrícula;Data de admissão;CPF;Escala;Entrada;Início do ciclo;Perfil;Gestor\r\n"
                + "Ana Gestora;ana-" + sufixo + "@x.test;G1;05/01/2026;529.982.247-25;8h 5x2;08:00;;gestor;\r\n"
                + "Bruno;bruno-" + sufixo + "@x.test;B2;02/03/2026;111.111.111-11;6x1;;;colaborador;G1\r\n"
                + "\"Carla, Dias\";carla-" + sufixo + "@x.test;C3;10/03/2026;;12x36;07:00;;colaborador;G1\r\n";
        String simulado = comToken(post("/api/rh/importacao/colaboradores"), rh.token(), corpo("csv", comErro, "gravar", true))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.gravado").value(false))
                .andExpect(jsonPath("$.validas").value(1))
                .andExpect(jsonPath("$.comErro").value(2))
                .andReturn().getResponse().getContentAsString();
        assertThat(simulado).contains("CPF inválido").contains("12x36 precisa do início do ciclo").contains("Carla, Dias");
        getComToken("/api/rh/colaboradores", rh.token()).andExpect(jsonPath("$", Matchers.hasSize(0)));

        String certo = comErro.replace("111.111.111-11", "").replace("12x36;07:00;;", "12x36;07:00;11/03/2026;");
        comToken(post("/api/rh/importacao/colaboradores"), rh.token(), corpo("csv", certo, "gravar", false))
                .andExpect(jsonPath("$.gravado").value(false)).andExpect(jsonPath("$.validas").value(3));
        comToken(post("/api/rh/importacao/colaboradores"), rh.token(), corpo("csv", certo, "gravar", true))
                .andExpect(jsonPath("$.gravado").value(true)).andExpect(jsonPath("$.validas").value(3));
        String lista = getComToken("/api/rh/colaboradores", rh.token()).andReturn().getResponse().getContentAsString();
        String gestorId = ((List<String>) JsonPath.read(lista, "$[?(@.matricula == 'G1')].id")).get(0);
        assertThat((List<String>) JsonPath.read(lista, "$[?(@.matricula == 'B2')].gestorId")).containsExactly(gestorId);
        assertThat((List<String>) JsonPath.read(lista, "$[?(@.matricula == 'C3')].escala")).containsExactly("DOZE_POR_TRINTA_E_SEIS");
        assertThat((List<Boolean>) JsonPath.read(lista, "$[?(@.matricula == 'G1')].temCpf")).containsExactly(true);

        // De novo: tudo já existe.
        comToken(post("/api/rh/importacao/colaboradores"), rh.token(), corpo("csv", certo, "gravar", true))
                .andExpect(jsonPath("$.gravado").value(false)).andExpect(jsonPath("$.comErro").value(3));
        getComToken("/api/rh/primeiros-passos", rh.token())
                .andExpect(jsonPath("$[?(@.chave == 'colaboradores')].feita").value(Matchers.contains(true)))
                .andExpect(jsonPath("$[?(@.chave == 'equipes')].feita").value(Matchers.contains(true)))
                .andExpect(jsonPath("$[?(@.chave == 'computadores')].feita").value(Matchers.contains(false)));
        getComToken("/api/rh/importacao/modelo", rh.token()).andExpect(status().isOk())
                .andExpect(header().string("Content-Type", Matchers.containsString("text/csv")));
    }
}
