# 0021 — LGPD: canal do titular, aceite dos termos e minutas

- **Status**: Aceita. Textos são minutas: precisam de revisão do jurídico antes da venda.
- **Data**: 2026-12-12

## Decisão
- **Canal do titular** (art. 18): qualquer pessoa logada abre pedidos (confirmação, acesso, correção, eliminação,
  portabilidade, informação sobre compartilhamento, revogação de consentimento). Prazo de 15 dias (art. 19, II),
  gravado no pedido; o RH responde "atendido" ou "não atendido" com texto. Nada é apagado (`solicitacao_titular`).
- **Meus dados**: download imediato em JSON (acesso e portabilidade) com conta, colaborador, CPF, formas de entrar
  (só o tipo), computadores, marcações (com distância da área no celular), ausências, ajustes, fechamentos, aceites e
  pedidos. Nunca hashes, templates nem coordenadas.
- **Aceite**: cada versão dos termos e da política (`PrivacidadeService.VERSAO_TERMOS`) é aceita uma vez, com data
  (`aceite_termos`, somente inserção). Mudou o texto em `docs/lgpd`, mude a versão: todos aceitam de novo.
- **Obrigação legal não se elimina a pedido**: marcações, NSR, comprovantes e AFD (Portaria 671, CLT art. 74). O
  cadastro facial sim (já existia: o próprio colaborador ou o RH apagam).
- Minutas em `docs/lgpd/`: política de privacidade, termos de uso, contrato de operador (DPA) e tabela de retenção.

## Pendências
- Jurídico: revisar as minutas, a base legal de cada dado e os prazos de retenção (`docs/lgpd/retencao.md`).
- Encarregado (DPO) de cada cliente: o nome e o contato entram na política do cliente.
