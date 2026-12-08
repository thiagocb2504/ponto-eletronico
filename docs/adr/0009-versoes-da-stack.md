# 0009 — Versões da stack

- **Status**: Aceita
- **Data**: 2026-12-07

## Decisão
- Backend: Java 21 + Spring Boot **3.5.x**, como pede o documento de estruturação.
- Web (painel e ponto): React 19, Vite 8, TypeScript 5.9, React Router 7, TanStack Query 5, Vitest 5, Node 24 na CI.
  (O agente Electron foi removido no ADR 0011 e o Angular trocado por React no ADR 0012.)
- Banco: PostgreSQL 16.

## Atenção
Em dezembro de 2026 o Spring Boot 4.x já existe e a linha 3.5 está no fim do suporte gratuito (confira as datas em
spring.io/projects/spring-boot#support). Para o piloto a 3.5 serve, mas a migração para a 4.x deve entrar no
planejamento antes da produção com várias empresas.
