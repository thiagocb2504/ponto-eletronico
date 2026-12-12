package br.com.pontoeletronico.rep;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Calendar;
import java.util.List;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.pdmodel.interactive.digitalsignature.PDSignature;
import org.apache.pdfbox.pdmodel.interactive.digitalsignature.SignatureOptions;
import org.bouncycastle.cms.CMSProcessableByteArray;
import org.bouncycastle.cms.CMSSignedDataGenerator;
import org.bouncycastle.cert.jcajce.JcaCertStore;

/**
 * Comprovante de Registro de Ponto do Trabalhador em PDF (Portaria MTP 671/2021, arts. 79 e 80), assinado em PAdES
 * (CAdES destacado dentro do PDF) quando houver certificado. Código puro: recebe as linhas já formatadas.
 */
public final class ComprovantePdf {

    public static final String TITULO = "Comprovante de Registro de Ponto do Trabalhador";

    /** Um rótulo e seu valor, na ordem dos incisos do art. 79. */
    public record Linha(String rotulo, String valor) {
    }

    private ComprovantePdf() {
    }

    public static byte[] gerar(List<Linha> linhas, Assinador.Chave chave, Calendar quando) {
        try (PDDocument doc = new PDDocument()) {
            PDPage pagina = new PDPage(PDRectangle.A5);
            doc.addPage(pagina);
            PDType1Font negrito = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
            PDType1Font normal = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
            PDType1Font mono = new PDType1Font(Standard14Fonts.FontName.COURIER);
            float margem = 36;
            float largura = pagina.getMediaBox().getWidth() - 2 * margem;
            float y = pagina.getMediaBox().getHeight() - margem;
            try (PDPageContentStream c = new PDPageContentStream(doc, pagina)) {
                y = texto(c, negrito, 12, margem, y, TITULO, largura) - 10;
                for (Linha l : linhas) {
                    y = texto(c, negrito, 8, margem, y, l.rotulo(), largura);
                    boolean hash = l.valor() != null && l.valor().matches("[0-9a-f]{64}");
                    y = texto(c, hash ? mono : normal, hash ? 7.5f : 10, margem, y - 1, l.valor(), largura) - 7;
                }
            }
            ByteArrayOutputStream saida = new ByteArrayOutputStream();
            doc.save(saida);
            return chave == null ? saida.toByteArray() : assinar(saida.toByteArray(), chave, quando);
        } catch (IOException e) {
            throw new IllegalStateException("Falha ao gerar o comprovante em PDF", e);
        }
    }

    /** PAdES: assinatura incremental, com CAdES destacado sobre os intervalos de bytes do PDF. */
    static byte[] assinar(byte[] pdf, Assinador.Chave chave, Calendar quando) throws IOException {
        try (PDDocument doc = org.apache.pdfbox.Loader.loadPDF(pdf);
             SignatureOptions opcoes = new SignatureOptions()) {
            PDSignature assinatura = new PDSignature();
            assinatura.setFilter(PDSignature.FILTER_ADOBE_PPKLITE);
            assinatura.setSubFilter(PDSignature.SUBFILTER_ETSI_CADES_DETACHED);
            assinatura.setName(chave.certificado().getSubjectX500Principal().getName());
            assinatura.setReason("Comprovante de registro de ponto (Portaria MTP 671/2021)");
            assinatura.setSignDate(quando);
            opcoes.setPreferredSignatureSize(16_384);
            doc.addSignature(assinatura, conteudo -> cms(conteudo, chave), opcoes);
            ByteArrayOutputStream saida = new ByteArrayOutputStream();
            doc.saveIncremental(saida);
            return saida.toByteArray();
        }
    }

    private static byte[] cms(InputStream conteudo, Assinador.Chave chave) throws IOException {
        try {
            CMSSignedDataGenerator gerador = new CMSSignedDataGenerator();
            gerador.addSignerInfoGenerator(Assinador.gerador(chave));
            gerador.addCertificates(new JcaCertStore(chave.cadeia()));
            return gerador.generate(new CMSProcessableByteArray(conteudo.readAllBytes()), false).getEncoded();
        } catch (IOException e) {
            throw e;
        } catch (Exception e) {
            throw new IOException("Falha ao assinar o comprovante", e);
        }
    }

    /** Escreve com quebra simples por largura; devolve o y da próxima linha. */
    private static float texto(PDPageContentStream c, PDType1Font fonte, float tamanho, float x, float y,
                               String valor, float largura) throws IOException {
        String restante = valor == null || valor.isBlank() ? "-" : seguro(valor, fonte);
        float altura = tamanho * 1.3f;
        while (!restante.isEmpty()) {
            int fim = restante.length();
            while (fim > 1 && fonte.getStringWidth(restante.substring(0, fim)) / 1000 * tamanho > largura) {
                fim--;
            }
            c.beginText();
            c.setFont(fonte, tamanho);
            c.newLineAtOffset(x, y - tamanho);
            c.showText(restante.substring(0, fim));
            c.endText();
            restante = restante.substring(fim);
            y -= altura;
        }
        return y;
    }

    /** As fontes padrão do PDF só têm WinAnsi: o que não couber vira "?". */
    private static String seguro(String valor, PDType1Font fonte) {
        StringBuilder sb = new StringBuilder();
        for (char ch : valor.toCharArray()) {
            try {
                fonte.encode(String.valueOf(ch));
                sb.append(ch);
            } catch (IllegalArgumentException | IOException e) {
                sb.append('?');
            }
        }
        return sb.toString();
    }

}
