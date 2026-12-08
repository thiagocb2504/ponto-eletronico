# 0007 — Regras de jornada e parâmetros da CLT

- **Status**: Proposta — validar com jurídico e contador antes da fase 7
- **Data**: 2026-12-07

## Decisão
O cálculo fica em `backend/.../jornada` como código puro, testado em `CalculadoraJornadaTest`.

| Regra | Valor | Fonte |
|-------|-------|-------|
| Dia da marcação | data local no fuso da empresa | — |
| Intervalo | nunca descontado; só conta o que foi registrado | decisão do projeto, CLT art. 71 |
| Intervalo mínimo (alerta) | > 6 h: 60 min; > 4 h: 15 min | CLT art. 71 |
| Tolerância diária | variação ≤ 10 min no dia não gera saldo; acima disso, conta tudo | CLT art. 58 §1º, Súmula 366 TST |
| Atraso | entrada > 5 min após o previsto | CLT art. 58 §1º |
| Limite de extras (alerta) | 2 h/dia | CLT art. 59 |
| Interjornada (alerta) | 11 h | CLT art. 66 |
| Falta | dia de trabalho passado, dentro do contrato, sem marcação | — |
| Dia em andamento | mostra trabalhado até agora; saldo só quando fecha | — |
| Fechamento | bloqueado com dia inconsistente ou período não terminado | — |

## Fora por enquanto
Feriados, escalas (12x36, noturna, jornada que cruza meia-noite), adicional noturno, DSR, compensação
semanal e banco de horas com validade. Entram na fase 7.

## Questão em aberto
"Intervalo mínimo de almoço aceito sem alerta" (documento de estruturação): implementado com o mínimo legal
até haver um valor definido.
