package br.com.pontoeletronico.dominio;

public enum OrigemRegistro {
    /** Marcada pelo próprio colaborador no navegador autorizado (nome mantido por compatibilidade com o banco). */
    AGENTE,
    /** Marcada pelo celular de quem o RH liberou, com conferência de área (ADR 0020). */
    CELULAR,
    /** Incluído pelo RH ao aprovar um ajuste. */
    RH
}
