package br.com.pontoeletronico.dominio;

/**
 * Perfis de acesso. RH vê todos os colaboradores da própria empresa; GESTOR vê e aprova só a própria equipe
 * (colaboradores com {@code gestor_id} apontando para ele, ADR 0016); COLABORADOR só o próprio registro.
 */
public enum Perfil {
    RH,
    GESTOR,
    COLABORADOR
}
