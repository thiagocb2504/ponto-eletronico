package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Busca a lista de projetos no GitHub (repositórios de uma organização ou usuário) ou no Jira Cloud (projetos do
 * site). O token é usado só nesta chamada: não é gravado nem registrado em log. Os endereços são fixos (GitHub) ou
 * restritos a *.atlassian.net (Jira), para o servidor não virar ponte para a rede interna.
 */
@Component
public class ProjetosExternos {

    public record Externo(String idExterno, String nome, String descricao) {
    }

    static final Pattern NOME_GITHUB = Pattern.compile("^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$");
    static final Pattern SITE_JIRA = Pattern.compile("^[a-z0-9][a-z0-9-]{0,62}\\.atlassian\\.net$");
    static final int MAXIMO = 200;

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NEVER).build();
    private final ObjectMapper json;
    private final String githubUrl;

    public ProjetosExternos(ObjectMapper json, @Value("${ponto.integracao.github-url:https://api.github.com}") String githubUrl) {
        this.json = json;
        this.githubUrl = githubUrl;
    }

    /** Repositórios não arquivados de uma organização (ou, se não for organização, de um usuário). */
    public List<Externo> github(String dono, String token) {
        if (dono == null || !NOME_GITHUB.matcher(dono).matches()) {
            throw ErroApi.invalido("Nome de organização ou usuário do GitHub inválido");
        }
        HttpResponse<String> r = get(githubUrl + "/orgs/" + dono + "/repos?per_page=100&type=all", bearer(token));
        if (r.statusCode() == 404) {
            r = get(githubUrl + "/users/" + dono + "/repos?per_page=100", bearer(token));
        }
        exigirOk(r, "GitHub");
        return lerGithub(r.body());
    }

    /** Projetos de um site do Jira Cloud (ex.: minhaempresa.atlassian.net), com e-mail e token de API. */
    public List<Externo> jira(String site, String email, String token) {
        String host = site == null ? "" : site.strip().toLowerCase().replaceFirst("^https://", "").replaceFirst("/+$", "");
        if (!SITE_JIRA.matcher(host).matches()) {
            throw ErroApi.invalido("Informe o site do Jira Cloud, como minhaempresa.atlassian.net");
        }
        if (email == null || email.isBlank() || token == null || token.isBlank()) {
            throw ErroApi.invalido("O Jira pede o e-mail e um token de API");
        }
        String basic = "Basic " + Base64.getEncoder().encodeToString((email.strip() + ":" + token.strip())
                .getBytes(StandardCharsets.UTF_8));
        HttpResponse<String> r = get("https://" + host + "/rest/api/3/project/search?maxResults=100", basic);
        exigirOk(r, "Jira");
        return lerJira(r.body());
    }

    List<Externo> lerGithub(String corpo) {
        List<Externo> lista = new ArrayList<>();
        for (JsonNode repo : ler(corpo)) {
            if (lista.size() >= MAXIMO || repo.path("archived").asBoolean(false)) {
                continue;
            }
            lista.add(new Externo(repo.path("full_name").asText(), repo.path("name").asText(),
                    texto(repo.path("description"))));
        }
        return lista;
    }

    List<Externo> lerJira(String corpo) {
        List<Externo> lista = new ArrayList<>();
        for (JsonNode p : ler(corpo).path("values")) {
            if (lista.size() >= MAXIMO || p.path("archived").asBoolean(false)) {
                continue;
            }
            lista.add(new Externo(p.path("key").asText(), p.path("name").asText(), texto(p.path("description"))));
        }
        return lista;
    }

    private static String texto(JsonNode no) {
        if (no.isMissingNode() || no.isNull() || no.asText().isBlank()) {
            return null;
        }
        String t = no.asText().strip();
        return t.length() > 500 ? t.substring(0, 500) : t;
    }

    private JsonNode ler(String corpo) {
        try {
            return json.readTree(corpo);
        } catch (IOException e) {
            throw ErroApi.invalido("Resposta inesperada do serviço externo");
        }
    }

    private static String bearer(String token) {
        return token == null || token.isBlank() ? null : "Bearer " + token.strip();
    }

    private HttpResponse<String> get(String url, String autorizacao) {
        HttpRequest.Builder req = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(15))
                .header("Accept", "application/json").header("User-Agent", "ponto-eletronico");
        if (autorizacao != null) {
            req.header("Authorization", autorizacao);
        }
        try {
            return http.send(req.GET().build(), HttpResponse.BodyHandlers.ofString());
        } catch (IOException e) {
            throw ErroApi.invalido("Não foi possível falar com o serviço externo agora");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw ErroApi.invalido("Importação interrompida");
        }
    }

    private static void exigirOk(HttpResponse<String> r, String servico) {
        if (r.statusCode() == 401 || r.statusCode() == 403) {
            throw ErroApi.invalido(servico + " recusou o acesso: confira o token");
        }
        if (r.statusCode() == 404) {
            throw ErroApi.invalido(servico + ": não encontrado");
        }
        if (r.statusCode() / 100 != 2) {
            throw ErroApi.invalido(servico + " respondeu com erro " + r.statusCode());
        }
    }
}
