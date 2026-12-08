package br.com.pontoeletronico.dominio;

/**
 * Jornada única para todos os colaboradores: 8 h por dia, escala 5x2 (segunda a sexta).
 * 40 h semanais; 200 h mensais pela convenção da CLT (40 h × 5 semanas), usada no valor da hora.
 * As colunas de jornada continuam no banco para permitir escalas diferentes no futuro (fase 7).
 */
public final class JornadaPadrao {

    public static final int CARGA_DIARIA_MINUTOS = 480;
    public static final String DIAS_TRABALHO = "1,2,3,4,5";
    public static final int HORAS_SEMANAIS = 40;
    public static final int HORAS_MENSAIS = 200;

    private JornadaPadrao() {
    }
}
