package br.com.pontoeletronico.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/**
 * Testes de invasão automatizados (docs/operacao/producao.md, seção 7). Não substituem o teste de terceiros com
 * relatório, mas garantem que cada item do roteiro continua fechado a cada mudança.
 */
class SegurancaTest extends IntegracaoBase {

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    RequestMappingHandlerMapping rotas;
    @Autowired
    JdbcClient jdbc;
    @Value("${ponto.jwt.segredo}")
    String segredo;

    // ---------- Isolamento entre empresas: varre TODAS as rotas com id ----------

    static final String CORPO_GENERICO = """
            {"aprovado": true, "motivo": "teste", "tipo": "PIN", "valor": "482193", "data": "2026-12-01",
             "perfil": "COLABORADOR", "gestorId": null, "nome": "X", "ativo": true, "resposta": "ok", "atendida": true,
             "deAcordo": true, "escala": "PADRAO_8H_5X2", "aPartirDe": "2026-12-01", "liberado": false,
             "justificativa": "teste", "projetoId": null}
            """;

    @Test
    void nenhumaRotaComIdDevolveDadoDeOutraEmpresa() throws Exception {
        Rh atacante = novaEmpresaComRh();
        Computador colabAtacante = novoColaboradorComComputador(atacante, "900");
        String tokenColabAtacante = tokenDoComputador(colabAtacante);

        Rh vitima = novaEmpresaComRh();
        Computador alvo = novoColaboradorComComputador(vitima, "900");
        String tokenAlvo = tokenDoComputador(alvo);
        String registro = JsonPath.read(comToken(post("/api/ponto/registros"), tokenAlvo, json.writeValueAsString(Map.of(
                "registros", List.of(Map.of("id", UUID.randomUUID(), "tipo", "ENTRADA",
                        "momento", Instant.now().minus(1, ChronoUnit.MINUTES).toString())))))
                .andReturn().getResponse().getContentAsString(), "$[0].id");

        String hoje = LocalDate.now(java.time.ZoneId.of("America/Sao_Paulo")).toString(); // dia no fuso da empresa, não no do servidor
        String consulta = "?de=" + hoje + "&ate=" + hoje + "&competencia=" + hoje.substring(0, 7) + "&ano=2026&status=PENDENTE&limite=10";
        List<String> vazamentos = new ArrayList<>();
        int verificadas = 0;
        for (var entrada : rotas.getHandlerMethods().entrySet()) {
            Set<RequestMethod> metodos = entrada.getKey().getMethodsCondition().getMethods();
            for (String padrao : entrada.getKey().getPatternValues()) {
                if (!padrao.startsWith("/api/") || !padrao.contains("{")) continue;
                String url = padrao.replace("{registroId}", registro).replaceAll("\\{[^}]+}", alvo.colaboradorId().toString());
                for (RequestMethod m : metodos) {
                    for (String token : List.of(atacante.token(), tokenColabAtacante)) {
                        var req = switch (m) {
                            case GET -> get(url + consulta);
                            case DELETE -> delete(url);
                            case POST -> post(url);
                            case PUT -> org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put(url);
                            default -> null;
                        };
                        if (req == null) continue;
                        // Corpo genérico que passa na validação da maioria das rotas: o que se testa é o id alheio.
                        MvcResult r = comToken(req, token, m == RequestMethod.GET || m == RequestMethod.DELETE ? null : CORPO_GENERICO).andReturn();
                        verificadas++;
                        if (r.getResponse().getStatus() / 100 == 2) {
                            vazamentos.add(m + " " + padrao + " -> " + r.getResponse().getStatus());
                        }
                    }
                }
            }
        }
        assertThat(verificadas).as("rotas com id verificadas").isGreaterThanOrEqualTo(60);
        assertThat(vazamentos).as("rotas que aceitaram id de outra empresa").isEmpty();
        // A vítima continua intacta.
        getComToken("/api/ponto/registros?de=" + LocalDate.parse(hoje).minusDays(1) + "&ate=" + hoje, tokenAlvo)
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$[0].id").value(registro));
    }

    // ---------- JWT ----------

    String tokenAssinado(byte[] chave, Instant emitido, Instant expira, UUID empresa) {
        NimbusJwtEncoder encoder = new NimbusJwtEncoder(new com.nimbusds.jose.jwk.source.ImmutableSecret<>(new SecretKeySpec(chave, "HmacSHA256")));
        JwtClaimsSet claims = JwtClaimsSet.builder().issuer("ponto-eletronico").subject(UUID.randomUUID().toString())
                .issuedAt(emitido).expiresAt(expira)
                .claim("empresa", empresa.toString()).claim("perfil", "RH").build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
    }

    @Test
    void jwtSemAssinaturaVencidoOuComOutraChaveERecusado() throws Exception {
        Rh rh = novaEmpresaComRh();
        String[] partes = rh.token().split("\\.");
        Base64.Encoder b64 = Base64.getUrlEncoder().withoutPadding();
        String none = b64.encodeToString("{\"alg\":\"none\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8)) + "." + partes[1] + ".";
        getComToken("/api/rh/colaboradores", none).andExpect(status().isUnauthorized());

        // Mesmo corpo, assinatura de outro token.
        Rh outro = novaEmpresaComRh();
        getComToken("/api/rh/colaboradores", partes[0] + "." + partes[1] + "." + outro.token().split("\\.")[2])
                .andExpect(status().isUnauthorized());

        byte[] chaveCerta = segredo.getBytes(StandardCharsets.UTF_8);
        Instant agora = Instant.now();
        getComToken("/api/rh/colaboradores", tokenAssinado(chaveCerta, agora.minus(10, ChronoUnit.HOURS), agora.minus(2, ChronoUnit.HOURS), rh.empresaId()))
                .andExpect(status().isUnauthorized());
        getComToken("/api/rh/colaboradores", tokenAssinado("outra-chave-qualquer-com-mais-de-32-bytes!!".getBytes(StandardCharsets.UTF_8),
                agora, agora.plus(1, ChronoUnit.HOURS), rh.empresaId()))
                .andExpect(status().isUnauthorized());
        getComToken("/api/rh/colaboradores", rh.token()).andExpect(status().isOk());
    }

    // ---------- Força bruta ----------

    @Test
    void forcaBrutaNoPinDoNavegadorAutorizadoBloqueiaDepoisDeCincoFalhas() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador c = novoColaboradorComComputador(rh, "910");
        for (int i = 0; i < 5; i++) {
            loginDispositivo(c, "PIN", "000" + i).andExpect(status().isUnauthorized());
        }
        loginDispositivo(c, "PIN", "1111").andExpect(status().isTooManyRequests());
        // Nem o PIN certo entra enquanto o bloqueio vale.
        loginDispositivo(c, "PIN", c.pin()).andExpect(status().isTooManyRequests());
    }

    @Test
    void forcaBrutaNoCodigoDePrimeiroAcessoBloqueia() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador c = novoColaboradorComComputador(rh, "911");
        int ultimo = 0;
        for (int i = 0; i < 7; i++) {
            ultimo = mvc.perform(post("/api/auth/primeiro-acesso").contentType("application/json").content(json.writeValueAsString(Map.of(
                    "serial", c.serial(), "tokenDispositivo", c.tokenDispositivo(), "codigo", "ZZZZ-" + i, "novoPin", "735194"))))
                    .andReturn().getResponse().getStatus();
        }
        assertThat(ultimo).isEqualTo(429);
    }

    // ---------- Imutabilidade (a aplicação não consegue alterar nem com SQL direto) ----------

    @Test
    void tabelasDeRegistroSaoSomenteInsercaoMesmoPelaAplicacao() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador c = novoColaboradorComComputador(rh, "920");
        String token = tokenDoComputador(c);
        comToken(post("/api/ponto/registros"), token, json.writeValueAsString(Map.of("registros", List.of(Map.of(
                "id", UUID.randomUUID(), "tipo", "ENTRADA", "momento", Instant.now().minus(5, ChronoUnit.MINUTES).toString())))))
                .andExpect(status().isOk());
        getComToken("/api/rh/colaboradores", rh.token()); // gera linha de auditoria
        for (String tabela : List.of("registro_ponto", "marcacao_rep", "comprovante_registro", "log_auditoria")) {
            String filtro = " where empresa_id = '" + rh.empresaId() + "'";
            assertThat(jdbc.sql("select count(*) from " + tabela + filtro).query(Long.class).single())
                    .as("linhas em " + tabela).isPositive();
            assertThatThrownBy(() -> jdbc.sql("delete from " + tabela + filtro).update())
                    .as("DELETE em " + tabela).rootCause().hasMessageContaining("somente inserção");
        }
        assertThatThrownBy(() -> jdbc.sql("update registro_ponto set momento = now() where empresa_id = :e")
                .param("e", rh.empresaId()).update()).rootCause().hasMessageContaining("somente inserção");
        assertThatThrownBy(() -> jdbc.sql("update log_auditoria set acao = 'x' where empresa_id = :e")
                .param("e", rh.empresaId()).update()).rootCause().hasMessageContaining("somente inserção");
    }

    // ---------- Cabeçalhos e CORS ----------

    @Test
    void respostasDaApiNaoSaoFarejadasNemCacheadasECorsNaoLiberaOutroSite() throws Exception {
        Rh rh = novaEmpresaComRh();
        getComToken("/api/rh/colaboradores", rh.token())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")));
        mvc.perform(options("/api/rh/colaboradores").header("Origin", "https://site-malicioso.example")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }

    @Test
    void erroNaoDevolveDetalheInternoNemPilha() throws Exception {
        Rh rh = novaEmpresaComRh();
        String corpo = getComToken("/api/equipe/colaboradores/nao-e-uuid/jornada?de=2026-01-01&ate=2026-01-02", rh.token())
                .andReturn().getResponse().getContentAsString();
        assertThat(corpo).doesNotContain("Exception", "at br.com", "org.springframework", "SQL");
    }

    // ---------- Segredos fora do repositório ----------

    @Test
    void repositorioNaoTemChavePrivadaNemArquivoDeAmbiente() throws IOException {
        Path raiz = Path.of("..").toAbsolutePath().normalize();
        Set<String> ignorar = Set.of(".git", "node_modules", "target", "dist", "modelos", "backups");
        List<String> achados = new ArrayList<>();
        try (Stream<Path> arquivos = Files.walk(raiz)) {
            arquivos.filter(Files::isRegularFile)
                    .filter(p -> raiz.relativize(p).toString().split("[/\\\\]").length > 0)
                    .filter(p -> { for (Path parte : raiz.relativize(p)) if (ignorar.contains(parte.toString())) return false; return true; })
                    .forEach(p -> {
                        String nome = p.getFileName().toString();
                        if (nome.equals(".env") || nome.endsWith(".pem") || nome.endsWith(".pfx") || nome.endsWith(".p12") || nome.endsWith(".key")) {
                            achados.add(raiz.relativize(p).toString());
                            return;
                        }
                        try {
                            if (Files.size(p) < 2_000_000 && Files.readString(p, StandardCharsets.ISO_8859_1).contains("-----BEGIN " + "PRIVATE KEY-----")) {
                                achados.add(raiz.relativize(p).toString());
                            }
                        } catch (IOException ignorado) {
                            // arquivo ilegível: não é texto
                        }
                    });
        }
        assertThat(achados).as("arquivos com segredo no repositório").isEmpty();
    }
}
