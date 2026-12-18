package br.com.pontoeletronico.servico;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import br.com.pontoeletronico.api.ErroApi;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

/** RF11: integração Jira/GitHub — leitura das respostas e recusa de endereços fora do esperado (sem rede). */
class ProjetosExternosTest {

    final ProjetosExternos externos = new ProjetosExternos(new ObjectMapper(), "http://127.0.0.1:9");

    @Test
    void leRepositoriosDoGithubIgnorandoArquivados() {
        var lista = externos.lerGithub("""
                [{"full_name":"org/portal","name":"portal","description":"Site novo","archived":false},
                 {"full_name":"org/velho","name":"velho","description":null,"archived":true},
                 {"full_name":"org/api","name":"api","description":"  "}]
                """);
        assertThat(lista).extracting(ProjetosExternos.Externo::idExterno).containsExactly("org/portal", "org/api");
        assertThat(lista.get(1).descricao()).isNull();
    }

    @Test
    void leProjetosDoJira() {
        var lista = externos.lerJira("""
                {"values":[{"key":"PORT","name":"Portal","description":"Cliente"},{"key":"OLD","name":"Antigo","archived":true}]}
                """);
        assertThat(lista).singleElement().satisfies(p -> {
            assertThat(p.idExterno()).isEqualTo("PORT");
            assertThat(p.nome()).isEqualTo("Portal");
        });
    }

    @Test
    void recusaSiteQueNaoEhDoJiraCloudEOrganizacaoInvalida() {
        // Evita que o servidor seja usado para chamar endereços da rede interna (SSRF).
        assertThatThrownBy(() -> externos.jira("169.254.169.254", "a@b.c", "t")).isInstanceOf(ErroApi.class);
        assertThatThrownBy(() -> externos.jira("intranet.local", "a@b.c", "t")).isInstanceOf(ErroApi.class);
        assertThatThrownBy(() -> externos.jira("x.atlassian.net.evil.com", "a@b.c", "t")).isInstanceOf(ErroApi.class);
        assertThatThrownBy(() -> externos.jira("empresa.atlassian.net", "", "t")).isInstanceOf(ErroApi.class);
        assertThatThrownBy(() -> externos.github("../../etc", null)).isInstanceOf(ErroApi.class);
        assertThatThrownBy(() -> externos.github("org?x=1", null)).isInstanceOf(ErroApi.class);
    }
}
