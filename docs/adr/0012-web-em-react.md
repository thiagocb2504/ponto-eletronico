# 0012 — Interface web em React

- **Status**: Aceita (decisão do dono do projeto)
- **Data**: 2026-12-07
- **Substitui**: [0010](0010-painel-do-rh.md) (Angular)

## Decisão
- A interface (painel do RH, "Meu ponto" e tela de bater ponto) passa de Angular para **React 19 + TypeScript**,
  com **Vite** no build, **React Router 7** e **TanStack Query** para as chamadas à API. Pasta: `web/`.
- O backend continua em Java 21 + Spring Boot.
- Mantido do Angular: as mesmas telas e rotas, o JWT no `sessionStorage`, a autorização do navegador no
  `localStorage` (ADR 0011), a fila de ponto offline, os horários no fuso da empresa e a CSP `script-src 'self'`
  (o build do Vite não gera script inline).
- Estado fora do React (sessão, fila, tema, navegador autorizado) fica em lojas observáveis simples
  (`nucleo/loja.ts` + `useSyncExternalStore`), para o cliente HTTP e a fila lerem sem depender de componentes.
- Tema claro e escuro, os dois na paleta Pistachio (verde; antes lilás); o padrão segue o sistema operacional.

## Consequências
- Testes com Vitest + Testing Library (`npm test`).
- Bundle único (~120 kB gzip); se crescer, dividir as páginas do RH com `React.lazy`.
