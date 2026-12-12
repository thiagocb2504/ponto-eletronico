package br.com.pontoeletronico.jornada;

import java.time.LocalDate;
import java.util.Map;
import java.util.Optional;

/** Feriados e ausências aprovadas de um colaborador num período, já resolvidos por dia. */
@FunctionalInterface
public interface Calendario {

    Calendario VAZIO = data -> Optional.empty();

    Optional<DiaEspecial> em(LocalDate data);

    static Calendario de(Map<LocalDate, DiaEspecial> dias) {
        Map<LocalDate, DiaEspecial> copia = Map.copyOf(dias);
        return data -> Optional.ofNullable(copia.get(data));
    }
}
