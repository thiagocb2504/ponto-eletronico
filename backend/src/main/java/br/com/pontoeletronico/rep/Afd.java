package br.com.pontoeletronico.rep;

import static br.com.pontoeletronico.rep.Leiaute.alfa;
import static br.com.pontoeletronico.rep.Leiaute.crc16;
import static br.com.pontoeletronico.rep.Leiaute.data;
import static br.com.pontoeletronico.rep.Leiaute.dataHora;
import static br.com.pontoeletronico.rep.Leiaute.num;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;

/**
 * Arquivo-Fonte de Dados (AFD) do REP-P, leiaute "004" do MTE (Portaria MTP 671/2021). Código puro: recebe os
 * registros já gravados e devolve o texto. Tipos 1 a 5 levam CRC-16/KERMIT; o tipo 7 leva o hash SHA-256 encadeado
 * calculado na hora da marcação ({@link #hashMarcacao}). Ver docs/rep-p/leiaute-afd-aej.md.
 */
public final class Afd {

    public static final String VERSAO = "004";

    /** Empregador e programa (cabeçalho, tipo 1). */
    public record Cabecalho(String cnpj, String cnoCaepf, String razaoSocial, String inpi, LocalDate inicio,
                            LocalDate fim, Instant geradoEm, String desenvolvedorCnpj) {
    }

    public sealed interface Registro permits Empresa, Empregado, EventoSensivel, Marcacao {
        long nsr();
    }

    /** Tipo 2: inclusão ou alteração da identificação do empregador. */
    public record Empresa(long nsr, Instant gravadoEm, String cpfResponsavel, String cnpj, String cnoCaepf,
                         String razaoSocial, String localPrestacao) implements Registro {
    }

    /** Tipo 5: inclusão (I), alteração (A) ou exclusão (E) de empregado. */
    public record Empregado(long nsr, Instant gravadoEm, char operacao, String cpf, String nome,
                            String cpfResponsavel) implements Registro {
    }

    /** Tipo 6: evento sensível. No REP-P: "07" disponibilidade e "08" indisponibilidade do serviço. */
    public record EventoSensivel(long nsr, Instant gravadoEm, String codigo) implements Registro {
    }

    /** Tipo 7: marcação de ponto do REP-P. Coletor "02" = navegador. */
    public record Marcacao(long nsr, Instant momento, String cpf, Instant gravadoEm, int coletor, boolean offline,
                           String hash) implements Registro {
    }

    private Afd() {
    }

    public static String nomeArquivo(String inpi, String cnpj) {
        return "AFD" + inpi + cnpj + "REP_P.txt";
    }

    /**
     * Hash do registro tipo 7: SHA-256 de NSR, tipo, data e hora da marcação, CPF, data e hora da gravação, coletor,
     * on-line/off-line e o hash da marcação anterior (se houver), concatenados como aparecem no arquivo.
     */
    public static String hashMarcacao(long nsr, Instant momento, String cpf, Instant gravadoEm, int coletor,
                                      boolean offline, String hashAnterior, ZoneId zona) {
        String base = camposHash(nsr, momento, cpf, gravadoEm, coletor, offline, zona);
        return Leiaute.sha256(base + (hashAnterior == null ? "" : hashAnterior));
    }

    private static String camposHash(long nsr, Instant momento, String cpf, Instant gravadoEm, int coletor,
                                     boolean offline, ZoneId zona) {
        return num(nsr, 9) + "7" + dataHora(momento, zona) + num(cpf, 12) + dataHora(gravadoEm, zona)
                + num(coletor, 2) + (offline ? "1" : "0");
    }

    public static String gerar(Cabecalho cab, List<? extends Registro> registros, ZoneId zona) {
        StringBuilder sb = new StringBuilder();
        String l1 = "000000000" + "1" + "1" + alfa(cab.cnpj(), 14) + num(cab.cnoCaepf(), 14)
                + alfa(cab.razaoSocial(), 150) + num(cab.inpi(), 17) + data(cab.inicio()) + data(cab.fim())
                + dataHora(cab.geradoEm(), zona) + VERSAO + "1" + alfa(cab.desenvolvedorCnpj(), 14) + alfa("", 30);
        linha(sb, l1 + crc16(l1));

        long t2 = 0, t5 = 0, t6 = 0, t7 = 0;
        List<? extends Registro> ordenados = registros.stream().sorted(Comparator.comparingLong(Registro::nsr)).toList();
        for (Registro r : ordenados) {
            switch (r) {
                case Empresa e -> {
                    String l = num(e.nsr(), 9) + "2" + dataHora(e.gravadoEm(), zona) + num(e.cpfResponsavel(), 14)
                            + "1" + alfa(e.cnpj(), 14) + num(e.cnoCaepf(), 14) + alfa(e.razaoSocial(), 150)
                            + alfa(e.localPrestacao(), 100);
                    linha(sb, l + crc16(l));
                    t2++;
                }
                case Empregado e -> {
                    String l = num(e.nsr(), 9) + "5" + dataHora(e.gravadoEm(), zona) + e.operacao() + num(e.cpf(), 12)
                            + alfa(e.nome(), 52) + alfa("", 4) + num(e.cpfResponsavel(), 11);
                    linha(sb, l + crc16(l));
                    t5++;
                }
                case EventoSensivel e -> {
                    linha(sb, num(e.nsr(), 9) + "6" + dataHora(e.gravadoEm(), zona) + num(e.codigo(), 2));
                    t6++;
                }
                case Marcacao m -> {
                    linha(sb, camposHash(m.nsr(), m.momento(), m.cpf(), m.gravadoEm(), m.coletor(), m.offline(), zona)
                            + alfa(m.hash(), 64));
                    t7++;
                }
            }
        }
        linha(sb, "999999999" + num(t2, 9) + num(0, 9) + num(0, 9) + num(t5, 9) + num(t6, 9) + num(t7, 9) + "9");
        linha(sb, Leiaute.linhaAssinatura());
        return sb.toString();
    }

    private static void linha(StringBuilder sb, String registro) {
        sb.append(registro).append(Leiaute.FIM_DE_LINHA);
    }
}
