# 0018 — Escalas por colaborador e hora noturna

- **Status**: Aceita (decisão do dono do projeto em 12/12/2026; substitui a parte "igual para todos" da 0013)
- **Data**: 2026-12-12

## Contexto
A jornada única (8 h, 5x2, ADR 0013) travava a venda para quem tem plantão, comércio aos sábados, meio período ou
turno da noite.

## Decisão
- O RH escolhe a escala de cada colaborador entre as do enum `jornada/Escala`. A **8 h 5x2 continua o padrão**.

  | Escala | Por dia | Dias | Semana | Mês (divisor) |
  |---|---|---|---|---|
  | `PADRAO_8H_5X2` | 8 h | seg–sex | 40 h | 200 h |
  | `SEIS_POR_UM` | 7 h 20 | seg–sáb | 44 h | 220 h |
  | `DOZE_POR_TRINTA_E_SEIS` | 12 h | dia sim, dia não a partir do início do ciclo | ~42 h | 180 h |
  | `MEIO_PERIODO_6H` | 6 h | seg–sex | 30 h | 150 h |
  | `MEIO_PERIODO_4H` | 4 h | seg–sex | 20 h | 100 h |
  | `NOTURNO_5X2` | 8 h reduzidas (22 h–6 h, 1 h de intervalo) | seg–sex | 40 h | 200 h |

- **Vigência**: a troca vale a partir de uma data (`escala_colaborador`). Cada dia é calculado com a escala vigente
  nele (`CalculadoraJornada.calcularPeriodo(Function<LocalDate, Contrato>, ...)`), então meses passados não mudam.
  Mês fechado não aceita troca retroativa.
- **Hora noturna** (CLT art. 73), para todos, não só para a escala noturna: o tempo entre 22 h e 5 h vale 8/7 do
  relógio; a prorrogação depois das 5 h de um trecho que vinha da noite também é noturna (Súmula 60, II, TST).
  `JornadaDia.noturnoMin` é a base do adicional de 20%.
- **Dia de trabalho na escala noturna**: marcação antes do meio-dia pertence ao dia anterior
  (`Contrato.diaDaMarcacao`). A tela de ponto mostra o turno das 22 h às 6 h como um dia só.

## Consequências
- `JornadaPadrao` deixa de ser regra; a web não usa mais a constante `JORNADA` para previsto.
- Pendente com o contador do cliente: divisor da 12x36 (180 h ou 220 h), intervalo indenizado na 12x36, regra exata
  da prorrogação noturna e escalas que precisam de acordo coletivo.
