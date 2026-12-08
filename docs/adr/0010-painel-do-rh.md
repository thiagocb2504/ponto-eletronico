# 0010 — Painel do RH em Angular

- **Status**: Substituída por [0012](0012-web-em-react.md) (React)
- **Data**: 2026-12-07

## Decisão
- Angular 22 com componentes standalone, signals e sem zone.js; rotas com carregamento sob demanda.
- Um único painel para RH e colaborador: o menu e as rotas mudam pelo perfil do JWT. O colaborador só tem
  "Meu ponto" (saldo, espelho, pedidos de ajuste). Bater ponto passou a ser na própria aplicação, só em navegador autorizado (ADR 0011).
- JWT no `sessionStorage` (some ao fechar a aba), nunca em cookie ou `localStorage`. 401 encerra a sessão.
- Horários e agrupamento por dia usam o fuso da empresa, que a API devolve no login (`fusoHorario`).
- Em produção o Caddy serve o build estático e faz proxy de `/api` no mesmo domínio (sem CORS), com CSP
  `script-src 'self'`. Por isso o CSS crítico inline do Angular está desligado.
- O espelho exporta CSV no navegador. O AFD oficial (Portaria 671) fica para a fase 7, no backend.

## Consequências
- Abrir o painel em outra aba exige novo login.
- Ajustes de desconsideração aparecem riscados no espelho: a marcação continua no banco (ADR 0005).
