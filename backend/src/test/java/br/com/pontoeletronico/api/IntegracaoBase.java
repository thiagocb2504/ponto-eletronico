package br.com.pontoeletronico.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import br.com.pontoeletronico.dominio.Empresa;
import br.com.pontoeletronico.dominio.EmpresaRepository;
import br.com.pontoeletronico.dominio.Perfil;
import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.jayway.jsonpath.JsonPath;
import io.zonky.test.db.AutoConfigureEmbeddedDatabase;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Testes de integração com PostgreSQL 16 real embarcado (sem Docker) e todas as migrações Flyway.
 * Cada teste cria a própria empresa, então os testes não interferem entre si.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@AutoConfigureEmbeddedDatabase(provider = AutoConfigureEmbeddedDatabase.DatabaseProvider.ZONKY,
        type = AutoConfigureEmbeddedDatabase.DatabaseType.POSTGRES)
abstract class IntegracaoBase {

    static final String SENHA_RH = "senha-do-rh-123";

    @Autowired
    MockMvc mvc;
    @Autowired
    ObjectMapper json;
    @Autowired
    EmpresaRepository empresas;
    @Autowired
    UsuarioRepository usuarios;
    @Autowired
    PasswordEncoder codificador;

    record Rh(UUID empresaId, String email, String token) {
    }

    record Computador(UUID colaboradorId, String serial, String tokenDispositivo, String pin) {
    }

    Rh novaEmpresaComRh() throws Exception {
        String cnpj = String.format("%014d", ThreadLocalRandom.current().nextLong(1L, 99_999_999_999_999L));
        Empresa empresa = empresas.save(new Empresa("Empresa " + cnpj, cnpj, "America/Sao_Paulo"));
        String email = "rh-" + UUID.randomUUID() + "@empresa.test";
        usuarios.save(new Usuario(empresa.getId(), "RH", email, codificador.encode(SENHA_RH), Perfil.RH));
        String token = loginPainel(email, SENHA_RH).andReturn().getResponse().getContentAsString();
        return new Rh(empresa.getId(), email, JsonPath.read(token, "$.token"));
    }

    ResultActions loginPainel(String email, String senha) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", email, "senha", senha))));
    }

    /** RH cadastra um colaborador com PIN e um dispositivo, como no fluxo real de implantação. */
    Computador novoColaboradorComComputador(Rh rh, String matricula) throws Exception {
        String corpo = json.writeValueAsString(Map.of(
                "nome", "Colaborador " + matricula,
                "email", "colab-" + UUID.randomUUID() + "@empresa.test",
                "matricula", matricula,
                "dataAdmissao", "2026-01-05"));
        String criado = comToken(post("/api/rh/colaboradores"), rh.token(), corpo)
                .andReturn().getResponse().getContentAsString();
        UUID colaboradorId = UUID.fromString(JsonPath.read(criado, "$.id"));

        comToken(put("/api/rh/colaboradores/" + colaboradorId + "/credenciais"), rh.token(),
                json.writeValueAsString(Map.of("tipo", "PIN", "valor", "4821")));

        String serial = "SERIAL-" + UUID.randomUUID();
        String disp = comToken(post("/api/rh/dispositivos"), rh.token(), json.writeValueAsString(Map.of(
                "colaboradorId", colaboradorId, "sistema", "UBUNTU", "serial", serial)))
                .andReturn().getResponse().getContentAsString();
        return new Computador(colaboradorId, serial, JsonPath.read(disp, "$.tokenDispositivo"), "4821");
    }

    ResultActions loginDispositivo(Computador computador, String tipo, String valor) throws Exception {
        return mvc.perform(post("/api/auth/dispositivo").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("serial", computador.serial(),
                        "tokenDispositivo", computador.tokenDispositivo(), "tipo", tipo, "valor", valor))));
    }

    String tokenDoComputador(Computador computador) throws Exception {
        String resposta = loginDispositivo(computador, "PIN", computador.pin()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(resposta, "$.token");
    }

    ResultActions comToken(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder req,
                           String token, String corpo) throws Exception {
        req.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
        if (corpo != null) {
            req.contentType(MediaType.APPLICATION_JSON).content(corpo);
        }
        return mvc.perform(req);
    }

    ResultActions getComToken(String url, String token) throws Exception {
        return comToken(get(url), token, null);
    }
}
