# 0013 — Jornada padrão: 8 h por dia, escala 5x2

- **Status**: Substituída em parte pela [0018](0018-escalas-por-colaborador.md): 8 h 5x2 continua o padrão, mas cada pessoa pode ter outra escala
- **Data**: 2026-12-07

## Decisão
- Todos os colaboradores têm a mesma jornada: **8 h por dia, de segunda a sexta (5x2)**.
- Isso dá **40 h semanais** e **200 h mensais** pela convenção da CLT (40 h × 5 semanas), usada no valor da hora.
- O previsto de cada mês é dias úteis × 8 h. Exemplo: dezembro de 2026 tem 23 dias úteis, ou seja, 184 h
  (feriados ainda não são descontados; ficam para a fase 7).
- O backend ignora carga e dias enviados no cadastro (`JornadaPadrao`) e a migração `V2` alinhou quem já existia.
  As colunas continuam no banco para permitir escalas diferentes no futuro.
