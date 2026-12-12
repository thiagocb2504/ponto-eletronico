package br.com.pontoeletronico.jornada;

/**
 * Área de onde o ponto pelo celular é esperado (ADR 0020): um círculo. A marcação nunca é bloqueada; fora da área
 * (descontada a imprecisão do aparelho) ela só é sinalizada para o RH.
 */
public record AreaPermitida(double latitude, double longitude, int raioM) {

    private static final double RAIO_TERRA_M = 6_371_008.8;

    /** Distância em metros (fórmula de haversine). */
    public static double distancia(double lat1, double lon1, double lat2, double lon2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return 2 * RAIO_TERRA_M * Math.asin(Math.min(1, Math.sqrt(a)));
    }

    public double distanciaAte(double lat, double lon) {
        return distancia(latitude, longitude, lat, lon);
    }

    /** Dentro se o círculo de incerteza do aparelho toca a área (precisão limitada a 200 m para não virar brecha). */
    public boolean contem(double lat, double lon, double precisaoM) {
        double folga = Math.min(Math.max(precisaoM, 0), 200);
        return distanciaAte(lat, lon) <= raioM + folga;
    }
}
