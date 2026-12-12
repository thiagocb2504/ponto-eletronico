package br.com.pontoeletronico.jornada;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** Feriados nacionais calculados (fase 7: calendário da empresa). */
class FeriadosNacionaisTest {

    @Test
    void pascoaDeAnosConhecidos() {
        assertThat(FeriadosNacionais.pascoa(2024)).isEqualTo(LocalDate.of(2024, 3, 31));
        assertThat(FeriadosNacionais.pascoa(2025)).isEqualTo(LocalDate.of(2025, 4, 20));
        assertThat(FeriadosNacionais.pascoa(2026)).isEqualTo(LocalDate.of(2026, 4, 5));
        assertThat(FeriadosNacionais.pascoa(2027)).isEqualTo(LocalDate.of(2027, 3, 28));
        assertThat(FeriadosNacionais.pascoa(2038)).isEqualTo(LocalDate.of(2038, 4, 25));
    }

    @Test
    void feriadosNacionaisDe2026() {
        Map<LocalDate, String> f = FeriadosNacionais.doAno(2026);
        assertThat(f).hasSize(10)
                .containsEntry(LocalDate.of(2026, 1, 1), "Confraternização Universal")
                .containsEntry(LocalDate.of(2026, 4, 3), "Sexta-feira da Paixão")
                .containsEntry(LocalDate.of(2026, 11, 20), "Dia Nacional de Zumbi e da Consciência Negra")
                .containsEntry(LocalDate.of(2026, 12, 25), "Natal");
        assertThat(new java.util.ArrayList<>(f.keySet())).isSorted();
    }

    @Test
    void consciencaNegraSoAPartirDe2024() {
        assertThat(FeriadosNacionais.doAno(2023)).doesNotContainKey(LocalDate.of(2023, 11, 20)).hasSize(9);
    }

    @Test
    void carnavalECorpusChristiSaoSugestoes() {
        Map<LocalDate, String> s = FeriadosNacionais.sugestoes(2026);
        assertThat(s).containsEntry(LocalDate.of(2026, 2, 16), "Carnaval (segunda-feira)")
                .containsEntry(LocalDate.of(2026, 2, 17), "Carnaval (terça-feira)")
                .containsEntry(LocalDate.of(2026, 6, 4), "Corpus Christi");
        assertThat(FeriadosNacionais.doAno(2026)).doesNotContainKeys(LocalDate.of(2026, 2, 17), LocalDate.of(2026, 6, 4));
    }
}
