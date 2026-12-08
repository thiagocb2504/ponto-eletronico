# 0003 — Autenticação com JWT e Argon2id

- **Status**: Aceita
- **Data**: 2026-12-07

## Decisão
- API sem estado: o backend emite JWT HS256 (Spring Security OAuth2 Resource Server + Nimbus) com
  `sub` (usuário), `empresa`, `perfil` e, quando houver, `colaborador` e `dispositivo`.
- Segredo em `PONTO_JWT_SEGREDO` (mínimo de 32 bytes; a aplicação não sobe sem ele).
- Validade: 8 h no painel, 12 h no navegador autorizado a bater ponto. Não há refresh token no MVP: expirou, faz login de novo.
- Senhas, PIN, CPF e RG com **Argon2id** (`Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8`).
- Usuário inexistente também roda o Argon2 (com hash fictício) para o tempo de resposta não revelar quais
  e-mails existem.
- 5 falhas em 15 min bloqueiam a chave (e-mail ou serial) com 429. Em memória: vale para uma instância.
- E-mail único no sistema todo, para o login do painel não precisar perguntar a empresa.

## Consequências
- Revogar um token antes de expirar não é possível. Desligamento desativa a conta, e o próximo login falha;
  o token atual vale até expirar (no máximo 12 h). Se isso virar problema, adicionar lista de revogação por `jti`.
- Com mais de uma instância da API, o limitador de tentativas precisa ir para o banco ou Redis.
- Uma pessoa com conta em duas empresas clientes precisaria de dois e-mails.
