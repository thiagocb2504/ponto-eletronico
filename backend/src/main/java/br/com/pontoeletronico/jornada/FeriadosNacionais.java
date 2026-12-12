package br.com.pontoeletronico.jornada;

import java.time.LocalDate;
import java.time.MonthDay;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;

/**
 * Feriados nacionais do Brasil, calculados (não precisam de cadastro):
 * Lei 662/1949, Lei 6.802/1980 (Aparecida), Lei 14.759/2023 (Consciência Negra, desde 2024) e a Sexta-feira da
 * Paixão (Lei 9.093/1995, observada em todo o país). Carnaval e Corpus Christi são ponto facultativo federal:
 * viram {@link #sugestoes(int) sugestões} que o RH adiciona se a empresa ou o município adotar.
 */
public final class FeriadosNacionais {

    private static final Map<MonthDay, String> FIXOS = new LinkedHashMap<>();

    static {
        FIXOS.put(MonthDay.of(1, 1), "Confraternização Universal");
        FIXOS.put(MonthDay.of(4, 21), "Tiradentes");
        FIXOS.put(MonthDay.of(5, 1), "Dia do Trabalho");
        FIXOS.put(MonthDay.of(9, 7), "Independência do Brasil");
        FIXOS.put(MonthDay.of(10, 12), "Nossa Senhora Aparecida");
        FIXOS.put(MonthDay.of(11, 2), "Finados");
        FIXOS.put(MonthDay.of(11, 15), "Proclamação da República");
        FIXOS.put(MonthDay.of(12, 25), "Natal");
    }

    private FeriadosNacionais() {
    }

    /** Feriados nacionais do ano, em ordem de data. */
    public static Map<LocalDate, String> doAno(int ano) {
        Map<LocalDate, String> dias = new TreeMap<>();
        FIXOS.forEach((md, nome) -> dias.put(md.atYear(ano), nome));
        if (ano >= 2024) {
            dias.put(LocalDate.of(ano, 11, 20), "Dia Nacional de Zumbi e da Consciência Negra");
        }
        dias.put(pascoa(ano).minusDays(2), "Sexta-feira da Paixão");
        return dias;
    }

    /** Pontos facultativos federais que muitas empresas e municípios tratam como feriado. */
    public static Map<LocalDate, String> sugestoes(int ano) {
        LocalDate pascoa = pascoa(ano);
        Map<LocalDate, String> dias = new TreeMap<>();
        dias.put(pascoa.minusDays(48), "Carnaval (segunda-feira)");
        dias.put(pascoa.minusDays(47), "Carnaval (terça-feira)");
        dias.put(pascoa.plusDays(60), "Corpus Christi");
        dias.put(LocalDate.of(ano, 12, 24), "Véspera de Natal");
        dias.put(LocalDate.of(ano, 12, 31), "Véspera de Ano-Novo");
        return dias;
    }

    /** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano). */
    public static LocalDate pascoa(int ano) {
        int a = ano % 19;
        int b = ano / 100;
        int c = ano % 100;
        int d = b / 4;
        int e = b % 4;
        int f = (b + 8) / 25;
        int g = (b - f + 1) / 3;
        int h = (19 * a + b - d - g + 15) % 30;
        int i = c / 4;
        int k = c % 4;
        int l = (32 + 2 * e + 2 * i - h - k) % 7;
        int m = (a + 11 * h + 22 * l) / 451;
        int mes = (h + l - 7 * m + 114) / 31;
        int dia = ((h + l - 7 * m + 114) % 31) + 1;
        return LocalDate.of(ano, mes, dia);
    }
}
