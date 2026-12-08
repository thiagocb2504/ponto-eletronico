# 0005 — Registro de ponto imutável, idempotente e sem bloqueio

- **Status**: Aceita
- **Data**: 2026-12-07

## Decisão
1. **Imutável**: `registro_ponto` e `log_auditoria` têm trigger que impede `UPDATE` e `DELETE` no banco.
   A entidade JPA é `@Immutable` e só há uma porta de escrita (`GravadorRegistroPonto`).
2. **Idempotente**: o id (UUID) é gerado no navegador no momento do clique. O envio usa
   `INSERT ... ON CONFLICT (id) DO NOTHING`; reenviar após queda de rede devolve `DUPLICADO`, não duplica.
3. **Sem bloqueio**: o servidor aceita marcações fora de ordem (duas entradas, saída sem entrada) e o cálculo
   sinaliza a inconsistência. A única recusa é marcação no futuro (relógio adiantado > 5 min).
4. **Ajustes**: o colaborador pede, o RH decide. Inclusão aprovada cria um registro novo com `origem = RH` e
   `ajuste_id`. Desconsideração aprovada só tira a marcação do cálculo; o registro original continua no banco.
   Ninguém aprova o próprio ajuste.
5. Cada registro guarda `momento` (relógio do computador) e `recebido_em` (relógio do servidor), para o RH ver
   marcações que chegaram tarde (offline).

## Por quê
A Portaria MTP 671/2021 pede que as marcações originais sejam preservadas e que o sistema não restrinja
a marcação. **Validar a leitura com o advogado trabalhista** antes do piloto.
