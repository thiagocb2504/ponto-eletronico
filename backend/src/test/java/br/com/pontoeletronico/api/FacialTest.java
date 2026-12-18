package br.com.pontoeletronico.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.ResultActions;

/** Fase 4 (RF01, RF17): cadastro facial cifrado, login 1:1, consentimento e direito de apagar. */
class FacialTest extends IntegracaoBase {

    @Autowired
    JdbcClient jdbc;

    /** Um "rosto" sintético: vetor base fixo por semente; amostras = base + ruído pequeno. */
    static List<Double> rosto(long semente, double ruido, long variacao) {
        Random base = new Random(semente);
        Random r = new Random(semente * 31 + variacao);
        List<Double> v = new ArrayList<>();
        for (int i = 0; i < 128; i++) v.add(base.nextDouble() * 0.4 - 0.2 + (r.nextDouble() - 0.5) * ruido);
        return v;
    }

    static List<List<Double>> amostras(long semente) {
        return List.of(rosto(semente, 0.02, 1), rosto(semente, 0.02, 2), rosto(semente, 0.02, 3), rosto(semente, 0.02, 4));
    }

    ResultActions cadastrar(String token, List<List<Double>> amostras, boolean consentimento) throws Exception {
        return comToken(put("/api/ponto/facial"), token, json.writeValueAsString(Map.of("amostras", amostras, "consentimento", consentimento)));
    }

    ResultActions loginFacial(Computador c, List<Double> descritor) throws Exception {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("serial", c.serial());
        corpo.put("tokenDispositivo", c.tokenDispositivo());
        corpo.put("descritor", descritor);
        return mvc.perform(post("/api/auth/facial").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo)));
    }

    @Test
    void cadastraEEntraPeloRosto() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador ana = novoColaboradorComComputador(rh, "300");
        String token = tokenDoComputador(ana);

        cadastrar(token, amostras(7), true).andExpect(status().isOk())
                .andExpect(jsonPath("$.cadastrado").value(true)).andExpect(jsonPath("$.amostras").value(4));

        loginFacial(ana, rosto(7, 0.02, 99)).andExpect(status().isOk())
                .andExpect(jsonPath("$.dispositivoId").isNotEmpty())
                .andExpect(jsonPath("$.perfil").value("COLABORADOR"));
        getComToken("/api/ponto/facial", token).andExpect(jsonPath("$.cadastrado").value(true));
        getComToken("/api/rh/colaboradores", rh.token()).andExpect(jsonPath("$[0].facial").value(true));
    }

    @Test
    void mesmoVetorReenviadoERecusadoComoReplay() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador ana = novoColaboradorComComputador(rh, "305");
        cadastrar(tokenDoComputador(ana), amostras(7), true);
        List<Double> capturado = rosto(7, 0.02, 55);
        loginFacial(ana, capturado).andExpect(status().isOk());
        // Quem interceptou o vetor e o reenvia não entra: câmera ao vivo nunca gera dois vetores idênticos.
        loginFacial(ana, capturado).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Leitura repetida. Olhe para a câmera de novo ou use o PIN."));
        // Uma nova leitura (vetor diferente, mesma pessoa) entra normalmente.
        loginFacial(ana, rosto(7, 0.02, 56)).andExpect(status().isOk());
        // A impressão guardada não é o vetor: 32 bytes de HMAC.
        org.assertj.core.api.Assertions.assertThat(jdbc.sql("select octet_length(impressao) from descritor_usado where colaborador_id = :c")
                .param("c", ana.colaboradorId()).query(Integer.class).list()).containsOnly(32);
    }

    @Test
    void rostoDeOutraPessoaERecusado() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador ana = novoColaboradorComComputador(rh, "301");
        cadastrar(tokenDoComputador(ana), amostras(7), true);

        loginFacial(ana, rosto(8, 0.02, 1)).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Rosto não reconhecido. Tente de novo ou use o PIN."));
    }

    @Test
    void semCadastroOrientaAUsarOPin() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador ana = novoColaboradorComComputador(rh, "302");
        loginFacial(ana, rosto(7, 0, 0)).andExpect(status().isUnprocessableEntity());
    }

    @Test
    void cadastroExigeConsentimentoComputadorAutorizadoEAmostrasCoerentes() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador ana = novoColaboradorComComputador(rh, "303");
        String token = tokenDoComputador(ana);

        cadastrar(token, amostras(7), false).andExpect(status().isUnprocessableEntity());
        cadastrar(token, List.of(rosto(7, 0.02, 1), rosto(7, 0.02, 2), rosto(9, 0.02, 3)), true)
                .andExpect(status().isUnprocessableEntity());
        cadastrar(token, List.of(rosto(7, 0.02, 1), rosto(7, 0.02, 2)), true).andExpect(status().isBadRequest());
        // RH logado no painel (sem computador autorizado) não cadastra rosto
        cadastrar(rh.token(), amostras(7), true).andExpect(status().isForbidden());
    }

    @Test
    void templateFicaCifradoNoBancoENuncaEmClaro() throws Exception {
        Rh rh = novaEmpresaComRh();
        Computador ana = novoColaboradorComComputador(rh, "304");
        List<List<Double>> amostras = amostras(7);
        cadastrar(tokenDoComputador(ana), amostras, true);

        byte[] gravado = jdbc.sql("select template_cifrado from credencial where colaborador_id = :c and tipo = 'FACIAL'")
                .param("c", ana.colaboradorId()).query(byte[].class).single();
        assertThat(gravado).hasSize(12 + 4 * 128 * 4 + 16); // IV + 4 amostras de 128 floats + tag GCM
        ByteBuffer claro = ByteBuffer.allocate(16);
        for (int i = 0; i < 4; i++) claro.putFloat(amostras.get(0).get(i).floatValue());
        assertThat(indice(gravado, claro.array())).isEqualTo(-1);
        Integer consentiu = jdbc.sql("select count(*) from credencial where colaborador_id = :c and consentimento_em is not null")
                .param("c", ana.colaboradorId()).query(Integer.class).single();
        assertThat(consentiu).isEqualTo(1);
    }

    @Test
    void titularEORhPodemApagarODesligamentoElimina() throws Exception {
        Rh rh = novaEmpresaComRh();
        Rh outraEmpresa = novaEmpresaComRh();
        Computador ana = novoColaboradorComComputador(rh, "305");
        String token = tokenDoComputador(ana);

        cadastrar(token, amostras(7), true);
        comToken(delete("/api/ponto/facial"), token, null).andExpect(status().isNoContent());
        loginFacial(ana, rosto(7, 0.02, 9)).andExpect(status().isUnprocessableEntity());

        cadastrar(token, amostras(7), true);
        comToken(delete("/api/rh/colaboradores/" + ana.colaboradorId() + "/facial"), outraEmpresa.token(), null).andExpect(status().isNotFound());
        comToken(delete("/api/rh/colaboradores/" + ana.colaboradorId() + "/facial"), rh.token(), null).andExpect(status().isNoContent());
        assertThat(contarFacial(ana)).isZero();

        cadastrar(token, amostras(7), true);
        comToken(post("/api/rh/colaboradores/" + ana.colaboradorId() + "/desligamento"), rh.token(),
                json.writeValueAsString(Map.of("data", "2026-11-30"))).andExpect(status().isNoContent());
        assertThat(contarFacial(ana)).isZero();
    }

    private int contarFacial(Computador c) {
        return jdbc.sql("select count(*) from credencial where colaborador_id = :c and tipo = 'FACIAL'")
                .param("c", c.colaboradorId()).query(Integer.class).single();
    }

    private static int indice(byte[] palheiro, byte[] agulha) {
        outer:
        for (int i = 0; i <= palheiro.length - agulha.length; i++) {
            for (int j = 0; j < agulha.length; j++) if (palheiro[i + j] != agulha[j]) continue outer;
            return i;
        }
        return -1;
    }
}
