package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.ColaboradorRepository;
import br.com.pontoeletronico.dominio.Credencial;
import br.com.pontoeletronico.dominio.CredencialRepository;
import br.com.pontoeletronico.dominio.TipoCredencial;
import br.com.pontoeletronico.seguranca.CofreBiometrico;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cadastro facial (RF01, RF17, ADR 0015). Recebe só vetores (embeddings) calculados no navegador; a imagem nunca
 * chega ao servidor. Exige consentimento explícito e permite ao titular apagar o cadastro a qualquer momento.
 */
@Service
public class FacialService {

    public static final int MIN_AMOSTRAS = 3;
    public static final int MAX_AMOSTRAS = 10;
    /** Amostras do mesmo cadastro precisam ser parecidas entre si: evita misturar rostos ou capturas ruins. */
    static final double DISPERSAO_MAXIMA = 0.6;

    public record Situacao(boolean cadastrado, Instant desde, int amostras) {
    }

    private final CredencialRepository credenciais;
    private final ColaboradorRepository colaboradores;
    private final CofreBiometrico cofre;
    private final Clock relogio;

    public FacialService(CredencialRepository credenciais, ColaboradorRepository colaboradores, CofreBiometrico cofre,
                         Clock relogio) {
        this.credenciais = credenciais;
        this.colaboradores = colaboradores;
        this.cofre = cofre;
        this.relogio = relogio;
    }

    /** O próprio colaborador cadastra, no computador autorizado (mesma câmera e iluminação do dia a dia). */
    @Transactional
    public Situacao cadastrar(UsuarioAutenticado eu, List<List<Double>> amostras, boolean consentimento) {
        UUID colaboradorId = eu.exigirColaborador();
        eu.exigirDispositivo();
        if (!consentimento) {
            throw ErroApi.invalido("É preciso aceitar o termo de uso da biometria facial");
        }
        List<float[]> vetores = validar(amostras);
        credenciais.eliminarTemplatesFaciais(colaboradorId);
        credenciais.flush();
        Instant agora = relogio.instant();
        credenciais.save(Credencial.facial(eu.empresaId(), colaboradorId, cofre.cifrar(colaboradorId, vetores),
                vetores.size(), agora));
        return new Situacao(true, agora, vetores.size());
    }

    @Transactional(readOnly = true)
    public Situacao situacao(UUID empresaId, UUID colaboradorId) {
        return facialAtivo(empresaId, colaboradorId)
                .map(c -> new Situacao(true, c.getConsentimentoEm(), c.getAmostras()))
                .orElse(new Situacao(false, null, 0));
    }

    /** Direito do titular (LGPD art. 18): elimina o template, não só desativa. */
    @Transactional
    public void apagar(UUID empresaId, UUID colaboradorId) {
        colaboradores.findByIdAndEmpresaId(colaboradorId, empresaId).orElseThrow(() -> ErroApi.naoEncontrado("Colaborador"));
        credenciais.eliminarTemplatesFaciais(colaboradorId);
        jdbc.sql("delete from descritor_usado where colaborador_id = :c").param("c", colaboradorId).update();
    }

    /** Guarda só por 24 h: o suficiente para recusar reenvio; depois some (minimização, LGPD art. 6º, III). */
    static final java.time.Duration GUARDA_IMPRESSAO = java.time.Duration.ofHours(24);

    private org.springframework.jdbc.core.simple.JdbcClient jdbc;

    @org.springframework.beans.factory.annotation.Autowired
    void antiReplay(org.springframework.jdbc.core.simple.JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Registra a impressão do vetor aceito. Devolve false se o mesmo vetor já foi usado nas últimas 24 h (replay).
     */
    @Transactional
    public boolean registrarUso(UUID colaboradorId, List<Double> descritor) {
        return jdbc.sql("""
                        insert into descritor_usado (colaborador_id, impressao, usado_em) values (:colaborador, :impressao, :agora)
                        on conflict do nothing
                        """)
                .param("colaborador", colaboradorId).param("impressao", cofre.impressao(colaboradorId, descritor))
                .param("agora", java.time.OffsetDateTime.ofInstant(relogio.instant(), java.time.ZoneOffset.UTC))
                .update() == 1;
    }

    /** Tarefa de fundo: apaga impressões com mais de 24 h. */
    @Transactional
    public int limparImpressoes() {
        return jdbc.sql("delete from descritor_usado where usado_em < :limite")
                .param("limite", java.time.OffsetDateTime.ofInstant(relogio.instant().minus(GUARDA_IMPRESSAO), java.time.ZoneOffset.UTC))
                .update();
    }

    /** Menor distância entre o vetor enviado e as amostras cadastradas; vazio se não houver cadastro. */
    @Transactional(readOnly = true)
    public Optional<Double> menorDistancia(UUID empresaId, UUID colaboradorId, List<Double> descritor) {
        float[] alvo = validarVetor(descritor);
        return facialAtivo(empresaId, colaboradorId).map(c -> cofre.decifrar(colaboradorId, c.getTemplateCifrado()).stream()
                .mapToDouble(a -> CofreBiometrico.distancia(a, alvo)).min().orElse(Double.MAX_VALUE));
    }

    private Optional<Credencial> facialAtivo(UUID empresaId, UUID colaboradorId) {
        return credenciais.findByColaboradorIdAndTipoAndAtivoTrue(colaboradorId, TipoCredencial.FACIAL)
                .filter(c -> colaboradores.findByIdAndEmpresaId(colaboradorId, empresaId).isPresent());
    }

    static List<float[]> validar(List<List<Double>> amostras) {
        if (amostras == null || amostras.size() < MIN_AMOSTRAS || amostras.size() > MAX_AMOSTRAS) {
            throw ErroApi.invalido("Envie de " + MIN_AMOSTRAS + " a " + MAX_AMOSTRAS + " amostras do rosto");
        }
        List<float[]> vetores = amostras.stream().map(FacialService::validarVetor).toList();
        for (int i = 0; i < vetores.size(); i++) {
            for (int j = i + 1; j < vetores.size(); j++) {
                if (CofreBiometrico.distancia(vetores.get(i), vetores.get(j)) > DISPERSAO_MAXIMA) {
                    throw ErroApi.invalido("As amostras não parecem ser do mesmo rosto. Refaça o cadastro com boa iluminação.");
                }
            }
        }
        return vetores;
    }

    static float[] validarVetor(List<Double> vetor) {
        if (vetor == null || vetor.size() != CofreBiometrico.DIMENSAO) {
            throw ErroApi.invalido("Vetor facial inválido");
        }
        float[] v = new float[CofreBiometrico.DIMENSAO];
        for (int i = 0; i < v.length; i++) {
            Double x = vetor.get(i);
            if (x == null || !Double.isFinite(x) || Math.abs(x) > 2) {
                throw ErroApi.invalido("Vetor facial inválido");
            }
            v[i] = x.floatValue();
        }
        return v;
    }
}
