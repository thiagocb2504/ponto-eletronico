package br.com.pontoeletronico.rep;

import br.com.pontoeletronico.config.PontoProperties;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.cert.Certificate;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import org.bouncycastle.asn1.ASN1EncodableVector;
import org.bouncycastle.asn1.DERSet;
import org.bouncycastle.asn1.cms.Attribute;
import org.bouncycastle.asn1.cms.AttributeTable;
import org.bouncycastle.asn1.ess.ESSCertIDv2;
import org.bouncycastle.asn1.ess.SigningCertificateV2;
import org.bouncycastle.asn1.pkcs.PKCSObjectIdentifiers;
import org.bouncycastle.cert.jcajce.JcaCertStore;
import org.bouncycastle.cms.CMSProcessableByteArray;
import org.bouncycastle.cms.CMSSignedData;
import org.bouncycastle.cms.CMSSignedDataGenerator;
import org.bouncycastle.cms.DefaultSignedAttributeTableGenerator;
import org.bouncycastle.cms.jcajce.JcaSignerInfoGeneratorBuilder;
import org.bouncycastle.operator.ContentSigner;
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder;
import org.bouncycastle.operator.jcajce.JcaDigestCalculatorProviderBuilder;
import org.springframework.stereotype.Component;

/**
 * Assinatura CAdES-BES destacada (.p7s) com o certificado ICP-Brasil configurado em {@code ponto.rep.certificado}
 * (arquivo PKCS#12). Sem certificado configurado, os arquivos saem sem .p7s (só para teste e homologação).
 */
@Component
public class Assinador {

    public record Chave(PrivateKey chave, X509Certificate certificado, List<X509Certificate> cadeia) {
    }

    private final PontoProperties.Rep config;
    private volatile Chave carregada;

    public Assinador(PontoProperties propriedades) {
        this.config = propriedades.rep();
    }

    public boolean configurado() {
        return config.assina();
    }

    /** CAdES destacado sobre {@code conteudo}; vazio se não houver certificado configurado. */
    public Optional<byte[]> assinar(byte[] conteudo) {
        if (!config.assina()) {
            return Optional.empty();
        }
        return Optional.of(assinar(conteudo, chave()));
    }

    public Optional<Chave> chaveConfigurada() {
        return config.assina() ? Optional.of(chave()) : Optional.empty();
    }

    public static byte[] assinar(byte[] conteudo, Chave chave) {
        try {
            CMSSignedDataGenerator gerador = new CMSSignedDataGenerator();
            gerador.addSignerInfoGenerator(gerador(chave));
            gerador.addCertificates(new JcaCertStore(chave.cadeia()));
            CMSSignedData assinado = gerador.generate(new CMSProcessableByteArray(conteudo), false);
            return assinado.getEncoded();
        } catch (Exception e) {
            throw new IllegalStateException("Falha ao assinar o arquivo", e);
        }
    }

    static org.bouncycastle.cms.SignerInfoGenerator gerador(Chave chave) throws Exception {
        String algoritmo = chave.chave().getAlgorithm().equals("EC") ? "SHA256withECDSA" : "SHA256withRSA";
        ContentSigner assinante = new JcaContentSignerBuilder(algoritmo).build(chave.chave());
        byte[] hashCert = MessageDigest.getInstance("SHA-256").digest(chave.certificado().getEncoded());
        ASN1EncodableVector atributos = new ASN1EncodableVector();
        // signing-certificate-v2: o que faz do CMS um CAdES-BES.
        atributos.add(new Attribute(PKCSObjectIdentifiers.id_aa_signingCertificateV2,
                new DERSet(new SigningCertificateV2(new ESSCertIDv2[]{new ESSCertIDv2(hashCert)}))));
        return new JcaSignerInfoGeneratorBuilder(new JcaDigestCalculatorProviderBuilder().build())
                .setSignedAttributeGenerator(new DefaultSignedAttributeTableGenerator(new AttributeTable(atributos)))
                .build(assinante, chave.certificado());
    }

    private Chave chave() {
        Chave c = carregada;
        if (c == null) {
            synchronized (this) {
                if (carregada == null) {
                    carregada = carregar(Path.of(config.certificado()), config.certificadoSenha().toCharArray());
                }
                c = carregada;
            }
        }
        return c;
    }

    public static Chave carregar(Path arquivo, char[] senha) {
        try (InputStream in = Files.newInputStream(arquivo)) {
            KeyStore ks = KeyStore.getInstance("PKCS12");
            ks.load(in, senha);
            for (String alias : Collections.list(ks.aliases())) {
                if (ks.isKeyEntry(alias)) {
                    PrivateKey chave = (PrivateKey) ks.getKey(alias, senha);
                    List<X509Certificate> cadeia = new ArrayList<>();
                    for (Certificate cert : ks.getCertificateChain(alias)) {
                        cadeia.add((X509Certificate) cert);
                    }
                    return new Chave(chave, cadeia.get(0), cadeia);
                }
            }
            throw new IllegalStateException("O arquivo do certificado não tem chave privada");
        } catch (Exception e) {
            throw new IllegalStateException("Não foi possível abrir o certificado do REP-P (" + arquivo.getFileName()
                    + "): confira o caminho e a senha", e);
        }
    }
}
