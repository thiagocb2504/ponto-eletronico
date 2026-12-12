package br.com.pontoeletronico.rep;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigInteger;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.cert.X509Certificate;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.bouncycastle.asn1.x500.X500Name;
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter;
import org.bouncycastle.cert.jcajce.JcaX509v3CertificateBuilder;
import org.bouncycastle.cms.CMSProcessableByteArray;
import org.bouncycastle.cms.CMSSignedData;
import org.bouncycastle.cms.SignerInformation;
import org.bouncycastle.cms.jcajce.JcaSimpleSignerInfoVerifierBuilder;
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder;
import org.junit.jupiter.api.Test;

/** Leiautes do AFD ("004") e do AEJ ("002") do MTE, assinatura CAdES e comprovante em PDF (Portaria 671/2021). */
class AfdAejTest {

    static final ZoneId SP = ZoneId.of("America/Sao_Paulo");
    static final Instant MARCACAO = LocalDate.of(2026, 12, 7).atTime(8, 0, 31).atZone(SP).toInstant();
    static final Instant GRAVACAO = MARCACAO.plusSeconds(2);

    @Test
    void crc16KermitDoExemploDoLeiaute() {
        assertThat(Leiaute.crc16("123456789")).isEqualTo("2189");
    }

    @Test
    void dataHoraTruncaOsSegundosEUsaOFusoDoEmpregador() {
        assertThat(Leiaute.dataHora(MARCACAO, SP)).isEqualTo("2026-12-07T08:00:00-0300");
    }

    @Test
    void cadaTipoDeRegistroTemOTamanhoDoLeiaute() {
        String h1 = Afd.hashMarcacao(3, MARCACAO, "52998224725", GRAVACAO, 2, false, null, SP);
        String h2 = Afd.hashMarcacao(4, MARCACAO.plusSeconds(3600), "52998224725", GRAVACAO.plusSeconds(3600), 2, true,
                h1, SP);
        String afd = Afd.gerar(new Afd.Cabecalho("11222333000181", null, "Empresa Ação Ltda", "12345678901234567",
                        LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31), GRAVACAO, "99888777000166"),
                List.of(
                        new Afd.Marcacao(4, MARCACAO.plusSeconds(3600), "52998224725", GRAVACAO.plusSeconds(3600), 2,
                                true, h2),
                        new Afd.Empresa(1, GRAVACAO, "52998224725", "11222333000181", null, "Empresa Ação Ltda",
                                "Rua das Flores, 10 - Centro"),
                        new Afd.Empregado(2, GRAVACAO, 'I', "52998224725", "Ana de Souza", null),
                        new Afd.Marcacao(3, MARCACAO, "52998224725", GRAVACAO, 2, false, h1),
                        new Afd.EventoSensivel(5, GRAVACAO, "07")),
                SP);

        assertThat(afd).endsWith("\r\n").doesNotContain("\r\n\r\n");
        List<String> linhas = List.of(afd.split("\r\n"));
        assertThat(linhas).extracting(String::length).containsExactly(302, 331, 118, 137, 137, 36, 64, 100);
        assertThat(linhas.get(0)).startsWith("0000000001111222333000181").contains("12345678901234567")
                .contains("2026-12-012026-12-31").contains("004199888777000166");
        // Ordenado por NSR, com CRC-16 nos tipos 1 a 5.
        assertThat(linhas.get(1)).startsWith("0000000012");
        assertThat(linhas.get(1).substring(327)).isEqualTo(Leiaute.crc16(linhas.get(1).substring(0, 327)));
        assertThat(linhas.get(2)).startsWith("0000000025").contains("I052998224725Ana de Souza");
        assertThat(linhas.get(3)).isEqualTo("0000000037" + "2026-12-07T08:00:00-0300" + "052998224725"
                + "2026-12-07T08:00:00-0300" + "02" + "0" + h1);
        assertThat(linhas.get(4).charAt(72)).isEqualTo('1'); // off-line
        assertThat(linhas.get(6)).isEqualTo("999999999" + "000000001" + "000000000" + "000000000" + "000000001"
                + "000000001" + "000000002" + "9");
        assertThat(linhas.get(7).trim()).isEqualTo("ASSINATURA_DIGITAL_EM_ARQUIVO_P7S");
        // Acentos em ISO-8859-1: 1 byte por caractere, o tamanho em bytes continua o do leiaute.
        assertThat(Leiaute.bytes(linhas.get(0))).hasSize(302);
        assertThat(Afd.nomeArquivo("12345678901234567", "11222333000181"))
                .isEqualTo("AFD1234567890123456711222333000181REP_P.txt");
    }

    @Test
    void hashEncadeadoMudaSeQualquerCampoOuOAnteriorMudar() {
        String a = Afd.hashMarcacao(1, MARCACAO, "52998224725", GRAVACAO, 2, false, null, SP);
        String b = Afd.hashMarcacao(2, MARCACAO, "52998224725", GRAVACAO, 2, false, a, SP);
        assertThat(a).hasSize(64).matches("[0-9a-f]+");
        assertThat(Afd.hashMarcacao(2, MARCACAO, "52998224725", GRAVACAO, 2, false, "0".repeat(64), SP)).isNotEqualTo(b);
        assertThat(Afd.hashMarcacao(2, MARCACAO, "52998224725", GRAVACAO, 2, true, a, SP)).isNotEqualTo(b);
        assertThat(Afd.hashMarcacao(2, MARCACAO, "52998224725", GRAVACAO, 2, false, a, SP)).isEqualTo(b);
    }

    @Test
    void aejSeparaPorBarraVerticalEContaOsRegistros() {
        Aej.Horario h = Aej.horarioDa("PADRAO_8H_5X2-0800", LocalTime.of(8, 0), 480, false, false);
        String aej = Aej.gerar(new Aej.Cabecalho("11222333000181", "123456789012", "Empresa | Ltda",
                        LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31), GRAVACAO, "12345678901234567"),
                List.of(new Aej.Vinculo(1, "52998224725", "Ana de Souza")), List.of(h),
                List.of(new Aej.Marcacao(1, MARCACAO, Aej.TipoMarcacao.E, 1, Aej.Fonte.O, h.codigo(), null),
                        new Aej.Marcacao(1, GRAVACAO.plusSeconds(4 * 3600), Aej.TipoMarcacao.S, 1, Aej.Fonte.I,
                                h.codigo(), "Esqueceu de marcar")),
                List.of(new Aej.Ausencia(1, 3, LocalDate.of(2026, 12, 7), 30L, 1)),
                new Aej.Programa("Ponto Eletrônico", "0.8.0", "99888777000166", "Dev Ltda", "dev@x.invalid"), SP);
        List<String> l = List.of(aej.split("\r\n"));
        assertThat(l.get(0)).isEqualTo("01|1|11222333000181||123456789012|Empresa   Ltda|2026-12-01|2026-12-31|"
                + "2026-12-07T08:00:00-0300|002");
        assertThat(l.get(1)).isEqualTo("02|1|3|12345678901234567");
        assertThat(l.get(2)).isEqualTo("03|1|52998224725|Ana de Souza");
        assertThat(l.get(3)).isEqualTo("04|PADRAO_8H_5X2-0800|480|0800|1200|1300|1700");
        assertThat(l.get(4)).isEqualTo("05|1|2026-12-07T08:00:00-0300|1|E|1|O|PADRAO_8H_5X2-0800|");
        assertThat(l.get(5)).isEqualTo("05|1|2026-12-07T12:00:00-0300||S|1|I||Esqueceu de marcar");
        assertThat(l.get(6)).isEqualTo("07|1|3|2026-12-07|30|1");
        assertThat(l.get(8)).isEqualTo("99|1|1|1|1|2|0|1|1");
        assertThat(l.get(9).trim()).isEqualTo("ASSINATURA_DIGITAL_EM_ARQUIVO_P7S");
    }

    @Test
    void horarioNoturnoInformaAJornadaReduzida() {
        Aej.Horario h = Aej.horarioDa("NOTURNO", LocalTime.of(22, 0), 480, true, false);
        assertThat(h.duracaoMin()).isEqualTo(480);
        assertThat(h.pares()).containsExactly(LocalTime.of(22, 0), LocalTime.of(2, 0), LocalTime.of(3, 0),
                LocalTime.of(6, 0));
    }

    static Assinador.Chave chaveDeTeste() throws Exception {
        KeyPairGenerator gerador = KeyPairGenerator.getInstance("RSA");
        gerador.initialize(2048);
        KeyPair par = gerador.generateKeyPair();
        X500Name nome = new X500Name("CN=Teste REP-P");
        Date agora = new Date();
        X509Certificate cert = new JcaX509CertificateConverter().getCertificate(new JcaX509v3CertificateBuilder(
                nome, BigInteger.ONE, agora, new Date(agora.getTime() + 86_400_000L), nome, par.getPublic())
                .build(new JcaContentSignerBuilder("SHA256withRSA").build(par.getPrivate())));
        return new Assinador.Chave(par.getPrivate(), cert, List.of(cert));
    }

    @Test
    void assinaturaCadesDestacadaConfereComOConteudo() throws Exception {
        Assinador.Chave chave = chaveDeTeste();
        byte[] conteudo = Leiaute.bytes("conteúdo do AFD\r\n");
        CMSSignedData cms = new CMSSignedData(new CMSProcessableByteArray(conteudo), Assinador.assinar(conteudo, chave));
        SignerInformation assinante = cms.getSignerInfos().getSigners().iterator().next();
        assertThat(assinante.verify(new JcaSimpleSignerInfoVerifierBuilder().build(chave.certificado()))).isTrue();
        assertThat(assinante.getSignedAttributes().get(
                org.bouncycastle.asn1.pkcs.PKCSObjectIdentifiers.id_aa_signingCertificateV2)).isNotNull();
    }

    @Test
    void comprovanteEmPdfAssinadoEmPades() throws Exception {
        byte[] pdf = ComprovantePdf.gerar(List.of(new ComprovantePdf.Linha("Trabalhador", "Ana de Souza"),
                new ComprovantePdf.Linha("Código hash (SHA-256)", "a".repeat(64))), chaveDeTeste(), Calendar.getInstance());
        try (PDDocument doc = Loader.loadPDF(pdf)) {
            assertThat(doc.getSignatureDictionaries()).hasSize(1);
            assertThat(doc.getSignatureDictionaries().get(0).getSubFilter()).isEqualTo("ETSI.CAdES.detached");
            assertThat(new org.apache.pdfbox.text.PDFTextStripper().getText(doc))
                    .contains(ComprovantePdf.TITULO).contains("Ana de Souza");
        }
    }
}
