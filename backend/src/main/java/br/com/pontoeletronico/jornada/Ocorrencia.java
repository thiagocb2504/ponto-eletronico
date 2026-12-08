package br.com.pontoeletronico.jornada;

/**
 * Situações encontradas no cálculo de um dia.
 * <ul>
 *   <li>INCONSISTENCIA: as marcações não fecham; o dia precisa de ajuste antes do fechamento.</li>
 *   <li>ALERTA: o dia fecha, mas o RH deve olhar (não bloqueia nada).</li>
 * </ul>
 * O sistema nunca bloqueia uma marcação: aceita e sinaliza aqui.
 */
public enum Ocorrencia {
    ENTRADA_DUPLICADA(Gravidade.INCONSISTENCIA),
    MARCACAO_SEM_ENTRADA(Gravidade.INCONSISTENCIA),
    ALMOCO_SEM_INICIO(Gravidade.INCONSISTENCIA),
    ALMOCO_SEM_FIM(Gravidade.INCONSISTENCIA),
    JORNADA_SEM_SAIDA(Gravidade.INCONSISTENCIA),

    FALTA(Gravidade.ALERTA),
    ATRASO(Gravidade.ALERTA),
    INTERVALO_INSUFICIENTE(Gravidade.ALERTA),
    HORAS_EXTRAS_ACIMA_LIMITE(Gravidade.ALERTA),
    INTERJORNADA_INSUFICIENTE(Gravidade.ALERTA),
    TRABALHO_EM_DIA_SEM_JORNADA(Gravidade.ALERTA);

    public enum Gravidade { INCONSISTENCIA, ALERTA }

    private final Gravidade gravidade;

    Ocorrencia(Gravidade gravidade) {
        this.gravidade = gravidade;
    }

    public Gravidade gravidade() {
        return gravidade;
    }

    public boolean inconsistencia() {
        return gravidade == Gravidade.INCONSISTENCIA;
    }
}
