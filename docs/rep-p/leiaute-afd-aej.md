# Leiautes do AFD e do AEJ (REP-P)

Resumo de trabalho dos leiautes publicados pelo MTE para a Portaria MTP 671/2021, lidos em 12/12/2026 em
`gov.br/trabalho-e-emprego/.../leiaute-do-arquivo-fonte-de-dados-afd.pdf` e `.../leiaute-do-arquivo-eletronico-de-jornada-aej.pdf`.
Confira sempre a versão vigente no gov.br antes de mudar o código (`rep/Afd.java`, `rep/Aej.java`).

## Regras comuns
- Texto ISO-8859-1, uma linha por registro terminada em CR LF, sem linha em branco.
- Data `AAAA-MM-dd`; data e hora `AAAA-MM-ddThh:mm:00ZZZZZ` (segundos sempre 00, fuso `-0300`).
- Última linha: `ASSINATURA_DIGITAL_EM_ARQUIVO_P7S` completada com espaços até 100 caracteres; a assinatura vai no
  arquivo `.p7s` ao lado.

## AFD — leiaute "004", campos de tamanho fixo
Ordenado por NSR. Alfanumérico alinhado à esquerda com espaços; numérico com zeros à esquerda; campo não usado em
branco. CRC-16/KERMIT (CCITT-TRUE, "123456789" → `2189`) em hexadecimal nos tipos 1 a 5.
Nome: `AFD` + nº INPI + CNPJ + `REP_P`.

| Tipo | Tamanho | Campos (posição) |
|---|---|---|
| 1 cabeçalho | 302 | `000000000` (1–9), `1`, tipo id empregador, CNPJ (12–25), CNO/CAEPF (26–39), razão social 150 (40–189), INPI 17 (190–206), data inicial, data final, data e hora da geração (227–250), versão `004`, tipo id desenvolvedor, CNPJ do desenvolvedor (255–268), modelo 30 (REP-C), CRC |
| 2 empregador | 331 | NSR, `2`, data e hora, CPF do responsável 14, tipo id, CNPJ, CNO/CAEPF, razão social 150, local de prestação 100, CRC |
| 4 ajuste do relógio | 73 | NSR, `4`, antes, depois, CPF do responsável 11, CRC (não usado: o relógio é o do servidor) |
| 5 empregado | 118 | NSR, `5`, data e hora, operação I/A/E, CPF 12, nome 52, demais dados 4, CPF do responsável 11, CRC |
| 6 evento sensível | 36 | NSR, `6`, data e hora, evento 2 (REP-P: `07` disponível, `08` indisponível) |
| 7 marcação REP-P | 137 | NSR, `7`, data e hora da marcação, CPF 12, data e hora da gravação, coletor 2 (`02` navegador), on-line `0`/off-line `1`, hash SHA-256 64 |
| 9 trailer | 64 | `999999999`, quantidades dos tipos 2, 3, 4, 5, 6 e 7 (9 dígitos cada), `9` |

Hash do tipo 7: SHA-256 da concatenação dos campos 1 a 7 como aparecem na linha + o hash do tipo 7 anterior (se
houver). Gravamos em hexadecimal minúsculo (ADR 0019, a confirmar com o jurídico).

## AEJ — leiaute "002", campos separados por `|`
Sem `|` depois do último campo. Tipos: `01` cabeçalho (CNPJ, CAEPF, CNO, razão social, período, geração, `002`),
`02` REPs (id, tipo `3` = REP-P, nº INPI), `03` vínculos (id, CPF, nome), `04` horário contratual (código, duração em
minutos já com hora reduzida, pares entrada/saída `hhmm`), `05` marcações (vínculo, data e hora, id do REP, `E`/`S`/`D`,
sequência do par, fonte `O` original / `I` incluída, código do horário na primeira entrada, motivo quando `D` ou `I`),
`06` matrícula eSocial (só com mais de um vínculo), `07` ausências e banco de horas (`1` DSR, `2` falta não
justificada, `3` banco de horas com minutos e `1` inclusão/`2` compensação, `4` folga de feriado), `08` programa
(nome, versão, CNPJ, razão social e e-mail do desenvolvedor), `99` quantidades de cada tipo.
