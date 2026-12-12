# Política de privacidade — MINUTA (versão 2026-12-12)

> Minuta técnica para revisão do jurídico. A empresa cliente (empregadora) é a **controladora**; quem fornece o
> sistema é a **operadora** (LGPD art. 5º, VI e VII). Ajuste nomes, encarregado e prazos antes de publicar.

## 1. Quem trata os seus dados
- Controladora: [razão social do empregador], CNPJ [ ], encarregado (DPO): [nome, e-mail].
- Operadora: [razão social do fornecedor], que hospeda e mantém o sistema seguindo as instruções da controladora.

## 2. Que dados, para quê e com qual base legal
| Dado | Finalidade | Base legal (LGPD) |
|---|---|---|
| Nome, e-mail, matrícula, cargo, admissão, escala | Identificar o trabalhador e calcular a jornada | Contrato (art. 7º, V) e obrigação legal (art. 7º, II) |
| CPF (hash para login e cópia cifrada) | Comprovante, AFD e AEJ exigidos pela Portaria MTP 671/2021; login opcional | Obrigação legal (art. 7º, II) |
| Marcações de ponto, NSR, hash, ajustes, ausências, fechamentos | Controle de jornada (CLT art. 74) | Obrigação legal (art. 7º, II) |
| Template facial (vetor de números, nunca a foto) | Login pelo rosto, opcional | Consentimento específico ou prevenção à fraude (art. 11, I e II, "g") — ver RIPD |
| Atestados (só período e motivo curto, nunca CID ou arquivo) | Abonar faltas | Obrigação legal e exercício de direitos (art. 11, II, "a" e "d") |
| Distância até a área no ponto pelo celular | Conferir a marcação externa | Legítimo interesse e obrigação legal — ver RIPD |
| Registro de auditoria (quem fez o quê, IP) | Segurança e prova | Legítimo interesse (art. 7º, IX) |

## 3. O que nunca é coletado
Tela, teclas, conteúdo, abas, sites, fotos, gravações, localização contínua ou coordenadas.

## 4. Com quem compartilhamos
Folha de pagamento e contabilidade (totais do mês), fiscalização do trabalho (AFD e AEJ, quando pedidos), Justiça
(quando houver ordem). Hospedagem: [provedor de nuvem], no Brasil.

## 5. Por quanto tempo
Ver `retencao.md`. Em resumo: registros de ponto pelo prazo exigido pela lei trabalhista; template facial até o
desligamento ou o pedido de eliminação.

## 6. Seus direitos
Confirmação, acesso, correção, anonimização ou eliminação do que não for obrigatório, portabilidade, informação
sobre compartilhamento e revogação do consentimento (art. 18). No sistema: **Privacidade → Fazer um pedido ao RH**
(resposta em até 15 dias) e **Baixar meus dados** (na hora). Também pode procurar a ANPD.

## 7. Segurança
HTTPS, senhas/PIN/RG com Argon2id, CPF e rosto cifrados com AES-256-GCM em chaves separadas, registro de auditoria
somente inserção, backups cifrados, acesso por perfil (RH, gestor da equipe, o próprio colaborador).
