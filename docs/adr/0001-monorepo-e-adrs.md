# 0001 — Monorepo e registro de decisões

- **Status**: Aceita
- **Data**: 2026-12-07

## Contexto
O sistema tem quatro partes (backend, agente, painel do RH, infra) que mudam juntas no início:
um campo novo no registro de ponto toca API, agente e painel.

## Decisão
Um único repositório com `backend/`, `agente/`, `painel-rh/`, `infra/` e `docs/`. Cada pasta tem
seu próprio build. As regras gerais ficam no `CLAUDE.md` da raiz; decisões, em `docs/adr`.

## Consequências
- Uma mudança que atravessa as camadas vira um único commit/PR.
- A CI roda o job de cada pasta separadamente.
- Se um dia o agente tiver ciclo de release próprio, pode ser extraído sem perder histórico (`git subtree`).

> Atualização: a pasta `agente/` foi removida quando o ponto passou para o navegador ([ADR 0011](0011-tudo-no-navegador.md)).
> Atualização: `painel-rh/` (Angular) virou `web/` (React) no [ADR 0012](0012-web-em-react.md).
