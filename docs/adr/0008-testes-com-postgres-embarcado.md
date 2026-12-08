# 0008 — Testes de integração com PostgreSQL embarcado

- **Status**: Aceita
- **Data**: 2026-12-07

## Decisão
Os testes de integração rodam contra um PostgreSQL 16 real, embarcado pelo `zonky embedded-postgres`, com
todas as migrações Flyway. Não usam H2 (outro dialeto) nem exigem Docker (Testcontainers).

## Consequências
- `./mvnw verify` funciona em qualquer máquina com JDK 21, inclusive na CI sem serviço Docker.
- Os triggers, índices parciais e `ON CONFLICT` são testados de verdade.
- A versão do Postgres dos testes acompanha a de produção pelo BOM `embedded-postgres-binaries-bom`.
