package br.com.pontoeletronico.dominio;

/** FACIAL guarda o template cifrado; os demais guardam hash Argon2id do valor. */
public enum TipoCredencial {
    FACIAL,
    PIN,
    CPF,
    RG;

    /** Normaliza o valor digitado antes de gerar ou conferir o hash. */
    public String normalizar(String valor) {
        if (valor == null) {
            return "";
        }
        return switch (this) {
            case CPF, PIN -> valor.replaceAll("\\D", "");
            case RG -> valor.replaceAll("[^0-9A-Za-z]", "").toUpperCase();
            case FACIAL -> throw new IllegalStateException("credencial facial não tem valor digitado");
        };
    }
}
