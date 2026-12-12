package br.com.pontoeletronico.rep;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;

/**
 * Regras de formatação comuns ao AFD e ao AEJ (leiautes do MTE para a Portaria MTP 671/2021): texto ISO-8859-1,
 * linhas terminadas em CR LF, data "AAAA-MM-dd" e data e hora "AAAA-MM-ddThh:mm:00ZZZZZ" (segundos sempre 00).
 */
public final class Leiaute {

    public static final String FIM_DE_LINHA = "\r\n";
    public static final String TEXTO_ASSINATURA = "ASSINATURA_DIGITAL_EM_ARQUIVO_P7S";

    private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("yyyy-MM-dd");
    private static final DateTimeFormatter DATA_HORA = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm':00'xx");

    private Leiaute() {
    }

    public static String data(LocalDate d) {
        return DATA.format(d);
    }

    /** Data e hora no fuso do empregador, truncada no minuto. */
    public static String dataHora(Instant momento, ZoneId zona) {
        return DATA_HORA.format(momento.atZone(zona));
    }

    /** Campo alfanumérico: alinhado à esquerda, completado com espaços, cortado no tamanho. */
    public static String alfa(String valor, int tamanho) {
        String limpo = limpar(valor);
        if (limpo.length() > tamanho) {
            limpo = limpo.substring(0, tamanho);
        }
        return limpo + " ".repeat(tamanho - limpo.length());
    }

    /** Campo numérico: só dígitos, zeros à esquerda. Vazio vira espaços (posições não utilizadas). */
    public static String num(String valor, int tamanho) {
        String digitos = valor == null ? "" : valor.replaceAll("\\D", "");
        if (digitos.isEmpty()) {
            return " ".repeat(tamanho);
        }
        if (digitos.length() > tamanho) {
            throw new IllegalArgumentException("valor numérico maior que o campo (" + tamanho + "): " + digitos.length());
        }
        return "0".repeat(tamanho - digitos.length()) + digitos;
    }

    public static String num(long valor, int tamanho) {
        return num(Long.toString(valor), tamanho);
    }

    /** Texto livre: sem quebras de linha nem barra vertical, só caracteres do ISO-8859-1. */
    public static String limpar(String valor) {
        if (valor == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder(valor.length());
        for (char c : valor.trim().toCharArray()) {
            if (c == '\r' || c == '\n' || c == '|' || c == '\t') {
                sb.append(' ');
            } else if (c > 0xFF || Character.isISOControl(c)) {
                sb.append('?');
            } else {
                sb.append(c);
            }
        }
        return sb.toString();
    }

    public static byte[] bytes(String texto) {
        return texto.getBytes(StandardCharsets.ISO_8859_1);
    }

    /** CRC-16/KERMIT (CCITT-TRUE): "123456789" dá 0x2189. Gravado como 4 dígitos hexadecimais. */
    public static String crc16(String registro) {
        int crc = 0x0000;
        for (byte b : bytes(registro)) {
            crc ^= (b & 0xFF);
            for (int i = 0; i < 8; i++) {
                crc = (crc & 1) != 0 ? (crc >>> 1) ^ 0x8408 : crc >>> 1;
            }
        }
        return String.format("%04X", crc & 0xFFFF);
    }

    public static String sha256(String texto) {
        try {
            return HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(bytes(texto)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    public static String linhaAssinatura() {
        return alfa(TEXTO_ASSINATURA, 100);
    }
}
