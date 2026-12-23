# 0025 — Desligamento encerra as sessões abertas

- **Status**: Aceita
- **Data**: 2026-12-22
- **Altera**: [0003](0003-autenticacao-jwt-argon2id.md)

## Contexto
O JWT valia até expirar (8 h no painel, 12 h no computador autorizado). Quem era desligado com a tela aberta seguia
consultando, e um gestor seguia vendo a equipe, embora a tela do RH diga que o acesso é bloqueado na hora.

## Decisão
- `FiltroAcessoAtivo` confere no banco, a cada chamada autenticada, se a conta continua ativa. Se não, responde 401 e a
  interface volta ao login.
- `usuario.desativado_em` guarda o momento do desligamento.
- `POST /api/ponto/registros` é a única exceção: a fila do navegador pode ter marcação feita sem rede **antes** do
  desligamento, e ela é obrigação legal. As feitas depois voltam como `REJEITADO`.

## Consequências
- Uma consulta a mais por chamada, pela chave primária. Sem cache de propósito: com cache o bloqueio não seria imediato.
- O acesso termina na hora em que o RH confirma, mesmo que a data informada seja futura. Quem ainda vai trabalhar deve
  ser desligado no fim do último dia.
- A marcação pendente só sobe se a sessão ainda estiver aberta no navegador; depois disso, o RH inclui por ajuste.
- Troca de perfil continua valendo só no próximo login ([ADR 0016](0016-perfil-gestor-de-equipe.md)).
