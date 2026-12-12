package br.com.pontoeletronico.jornada;

import java.util.Objects;

/**
 * Feriado ou ausência aprovada num dia.
 *
 * @param minutosAbonados só para ABONO parcial: minutos tirados da jornada prevista (0 = dia inteiro)
 */
public record DiaEspecial(TipoDia tipo, String descricao, int minutosAbonados) {

    public DiaEspecial {
        Objects.requireNonNull(tipo, "tipo");
        if (tipo == TipoDia.TRABALHO || tipo == TipoDia.FOLGA || tipo == TipoDia.FORA_DO_CONTRATO) {
            throw new IllegalArgumentException("Dia especial é feriado ou ausência, não " + tipo);
        }
        if (minutosAbonados < 0 || (minutosAbonados > 0 && tipo != TipoDia.ABONO)) {
            throw new IllegalArgumentException("Só abono pode ser parcial");
        }
    }

    public static DiaEspecial feriado(String nome) {
        return new DiaEspecial(TipoDia.FERIADO, nome, 0);
    }

    /** Abono de algumas horas: o dia continua de trabalho, com a jornada prevista reduzida. */
    public boolean parcial() {
        return minutosAbonados > 0;
    }
}
