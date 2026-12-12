package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.config.PontoProperties;
import br.com.pontoeletronico.dominio.ComprovanteRepository;
import br.com.pontoeletronico.dominio.ComprovanteRepository.Dados;
import br.com.pontoeletronico.dominio.OrigemRegistro;
import br.com.pontoeletronico.jornada.TipoRegistro;
import br.com.pontoeletronico.rep.Assinador;
import br.com.pontoeletronico.rep.ComprovantePdf;
import br.com.pontoeletronico.seguranca.CofreDados;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HexFormat;
import java.util.List;
import java.util.TimeZone;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Comprovante de Registro de Ponto do Trabalhador (Portaria MTP 671/2021, arts. 79 e 80): empregador (nome, CNPJ,
 * CNO/CAEPF), local de prestação, número do programa no INPI, nome e CPF do trabalhador, data e horário, NSR e o
 * hash SHA-256 da marcação (o mesmo do registro tipo 7 do AFD). Em PDF, assinado em PAdES quando há certificado.
 * O CPF aparece só para o próprio trabalhador e para quem acompanha a equipe dele.
 */
@Service
public class ComprovanteService {

    public record Comprovante(UUID registroId, long nsr, String empresaNome, String cnpj, String cnoCaepf,
                              String localPrestacao, String inpi, String colaboradorNome, String cpf,
                              String matricula, TipoRegistro tipo, Instant momento, Instant recebidoEm,
                              OrigemRegistro origem, String fusoHorario, String codigo, String hash, Boolean offline) {
    }

    public record Pdf(String nome, byte[] conteudo, boolean assinado) {
    }

    private static final DateTimeFormatter DATA_HORA = DateTimeFormatter.ofPattern("dd/MM/yyyy 'às' HH:mm");

    private final ComprovanteRepository comprovantes;
    private final EquipeService equipe;
    private final CofreDados cofre;
    private final PontoProperties.Rep rep;
    private final Assinador assinador;
    private final Clock relogio;

    public ComprovanteService(ComprovanteRepository comprovantes, EquipeService equipe, CofreDados cofre,
                              PontoProperties propriedades, Assinador assinador, Clock relogio) {
        this.comprovantes = comprovantes;
        this.equipe = equipe;
        this.cofre = cofre;
        this.rep = propriedades.rep();
        this.assinador = assinador;
        this.relogio = relogio;
    }

    @Transactional(readOnly = true)
    public Comprovante meu(UsuarioAutenticado eu, UUID registroId) {
        UUID colaboradorId = eu.exigirColaborador();
        Dados d = comprovantes.buscar(eu.empresaId(), registroId)
                .filter(x -> x.colaboradorId().equals(colaboradorId))
                .orElseThrow(() -> ErroApi.naoEncontrado("Comprovante"));
        return montar(d);
    }

    @Transactional(readOnly = true)
    public Comprovante daEquipe(UsuarioAutenticado eu, UUID registroId) {
        Dados d = comprovantes.buscar(eu.empresaId(), registroId).orElseThrow(() -> ErroApi.naoEncontrado("Comprovante"));
        equipe.exigir(eu, d.colaboradorId());
        return montar(d);
    }

    @Transactional(readOnly = true)
    public Pdf pdf(Comprovante c) {
        ZoneId zona = ZoneId.of(c.fusoHorario());
        List<ComprovantePdf.Linha> linhas = new ArrayList<>();
        linhas.add(new ComprovantePdf.Linha("Empregador", c.empresaNome()));
        linhas.add(new ComprovantePdf.Linha("CNPJ", c.cnpj()
                + (c.cnoCaepf() != null ? "  ·  " + (c.cnoCaepf().length() == 12 ? "CNO " : "CAEPF ") + c.cnoCaepf() : "")));
        linhas.add(new ComprovantePdf.Linha("Local de prestação de serviços", c.localPrestacao()));
        linhas.add(new ComprovantePdf.Linha("Programa (REP-P) — registro no INPI", c.inpi().isBlank() ? "em registro" : c.inpi()));
        linhas.add(new ComprovantePdf.Linha("Trabalhador", c.colaboradorNome()));
        linhas.add(new ComprovantePdf.Linha("CPF", c.cpf() != null ? c.cpf() : "não informado ao RH"));
        linhas.add(new ComprovantePdf.Linha("Data e horário da marcação", DATA_HORA.format(c.momento().atZone(zona))
                + " (" + c.fusoHorario() + ")"));
        linhas.add(new ComprovantePdf.Linha("NSR", String.format("%09d", c.nsr())));
        linhas.add(new ComprovantePdf.Linha("Código hash (SHA-256)", c.hash()));
        Calendar agora = Calendar.getInstance(TimeZone.getTimeZone(zona));
        agora.setTimeInMillis(relogio.millis());
        byte[] conteudo = ComprovantePdf.gerar(linhas, assinador.chaveConfigurada().orElse(null), agora);
        return new Pdf("comprovante-nsr-" + String.format("%09d", c.nsr()) + ".pdf", conteudo, assinador.configurado());
    }

    Comprovante montar(Dados d) {
        String cpf = cofre.decifrarCpf(d.colaboradorId(), d.cpfCifrado());
        return new Comprovante(d.registroId(), d.nsr(), d.empresaNome(), formatarCnpj(d.cnpj()), d.cnoCaepf(),
                d.localPrestacao(), rep.inpi(), d.colaboradorNome(), cpf == null ? null : formatarCpf(cpf),
                d.matricula(), d.tipo(), d.momento(), d.recebidoEm(), d.origem(), d.fusoHorario(), codigo(d),
                d.hash(), d.offline());
    }

    /** Código curto (20 hexadecimais em grupos de 4) para conferência a olho; o oficial é o hash SHA-256. */
    static String codigo(Dados d) {
        if (d.hash() != null) {
            String h = d.hash().toUpperCase().substring(0, 20);
            return String.join("-", h.substring(0, 4), h.substring(4, 8), h.substring(8, 12), h.substring(12, 16),
                    h.substring(16, 20));
        }
        String texto = String.join("|", Long.toString(d.nsr()), d.cnpj(), d.registroId().toString(), d.tipo().name(),
                d.momento().toString(), d.colaboradorId().toString());
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(texto.getBytes(StandardCharsets.UTF_8));
            String hex = HexFormat.of().withUpperCase().formatHex(hash).substring(0, 20);
            return String.join("-", hex.substring(0, 4), hex.substring(4, 8), hex.substring(8, 12),
                    hex.substring(12, 16), hex.substring(16, 20));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    static String formatarCnpj(String c) {
        return c.length() != 14 ? c
                : c.substring(0, 2) + "." + c.substring(2, 5) + "." + c.substring(5, 8) + "/" + c.substring(8, 12)
                + "-" + c.substring(12);
    }

    static String formatarCpf(String c) {
        return c.length() != 11 ? c
                : c.substring(0, 3) + "." + c.substring(3, 6) + "." + c.substring(6, 9) + "-" + c.substring(9);
    }
}
