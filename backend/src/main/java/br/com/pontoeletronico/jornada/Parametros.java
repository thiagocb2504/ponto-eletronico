package br.com.pontoeletronico.jornada;

/**
 * Parâmetros legais do cálculo. Os valores de {@link #clt()} seguem a CLT e precisam ser
 * validados pelo jurídico e pelo contador antes do fechamento (fase 7).
 *
 * @param toleranciaMarcacaoMin  variação por marcação que não gera atraso (CLT art. 58, §1º: 5 min)
 * @param toleranciaDiariaMin    variação diária total desconsiderada (CLT art. 58, §1º: 10 min).
 *                               Se ultrapassada, conta-se o tempo todo (Súmula 366 do TST)
 * @param limiteExtrasDiaMin     horas extras acima disso geram alerta (CLT art. 59: 2 h)
 * @param interjornadaMinimaMin  descanso mínimo entre jornadas (CLT art. 66: 11 h)
 */
public record Parametros(int toleranciaMarcacaoMin,
                         int toleranciaDiariaMin,
                         int limiteExtrasDiaMin,
                         int interjornadaMinimaMin) {

    public static Parametros clt() {
        return new Parametros(5, 10, 120, 11 * 60);
    }

    /**
     * Intervalo intrajornada mínimo para a duração trabalhada (CLT art. 71):
     * acima de 6 h, 1 h; acima de 4 h até 6 h, 15 min; até 4 h, nenhum.
     */
    public long intervaloMinimoPara(long trabalhadoMin) {
        if (trabalhadoMin > 6 * 60) {
            return 60;
        }
        if (trabalhadoMin > 4 * 60) {
            return 15;
        }
        return 0;
    }
}
