# Retenção de dados — PROPOSTA para o jurídico

| Dado | Proposta | Motivo | No sistema hoje |
|---|---|---|---|
| Marcações, NSR, comprovantes, AFD, ajustes, fechamentos | 5 anos após o desligamento (mínimo) | Prescrição trabalhista (CF art. 7º, XXIX) e fiscalização | Somente inserção; nada é apagado |
| CPF cifrado | Enquanto houver marcação retida | Exigido no AFD e no comprovante | Mantido |
| Template facial | Até o desligamento ou o pedido | Minimização (dado sensível) | Eliminado no desligamento e a pedido |
| Distância da área (celular) | Junto com a marcação | Prova da marcação externa | Somente inserção |
| Registro de auditoria | 5 anos | Segurança e prova | Somente inserção |
| Tentativas de login | 15 minutos | Proteção contra força bruta | Limpo de hora em hora |
| Pedidos do titular e aceites | 5 anos após o desligamento | Prova de atendimento (art. 37) | Mantidos |
| Backups | 30 dias diários + 12 mensais | Recuperação de desastre | `infra/scripts/backup.sh` |

Pendente: rotina de anonimização após o prazo (fica para depois da definição do jurídico).
