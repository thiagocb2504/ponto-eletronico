# 0019 — REP-P: CPF cifrado, AFD, AEJ e comprovante assinado (Portaria MTP 671/2021)

- **Status**: Aceita (decisão do dono do projeto em 12/12/2026). Pendente: registro no INPI, certificado ICP-Brasil,
  atestado técnico e validação jurídica.
- **Data**: 2026-12-12

## Contexto
Para vender, o programa precisa funcionar como REP-P: a fiscalização pede o AFD e o AEJ assinados, e o trabalhador
tem direito ao comprovante de cada marcação com CPF, número do INPI e hash. O CPF era guardado só como hash.

## Decisão
- **CPF cifrado**: além do hash Argon2id (login), o CPF fica cifrado com AES-256-GCM (`CofreDados`, chave
  `PONTO_CHAVE_DADOS`, separada da biométrica, AAD = id do colaborador). Só é decifrado para comprovante, AFD e AEJ.
  Quem entra por CPF ganha a cópia cifrada sozinho; o RH vê "sem CPF" nos demais.
- **NSR** por empresa (`contador_nsr`) para todos os registros do REP-P: tipo 2 (empregador, na primeira marcação e
  a cada alteração), tipo 5 (empregado: inclusão quando o CPF passa a existir, alteração, exclusão no
  desligamento), tipo 6 (disponibilidade do serviço) e tipo 7 (marcação). **Ajuste do RH não é marcação do REP-P**:
  não consome NSR e aparece no AEJ como marcação incluída ("I") com o motivo.
- **Tipo 7** (`marcacao_rep`, somente inserção): coletor "02" (navegador), on-line/off-line (o navegador marca o que
  ficou na fila sem rede; sem a informação, mais de 2 min de atraso = off-line) e hash SHA-256 de NSR, tipo, data e
  hora da marcação, CPF, data e hora da gravação, coletor, on/off-line e o hash da marcação anterior. Calculado na
  mesma transação, com a linha do contador travada: o encadeamento não tem buraco.
- **AFD** leiaute "004" e **AEJ** leiaute "002" do MTE (ver `docs/rep-p/leiaute-afd-aej.md`), ISO-8859-1, CR LF,
  CRC-16/KERMIT nos tipos 1 a 5 do AFD. Entregues num .zip com a assinatura **CAdES destacada (.p7s)** do
  certificado em `PONTO_REP_CERTIFICADO` (PKCS#12). Sem certificado, o .zip leva um LEIA-ME no lugar e a tela avisa.
- **Comprovante** (arts. 79 e 80): empregador, CNO/CAEPF, local de prestação, INPI, nome e CPF, data e hora, NSR e
  o hash do tipo 7. Em PDF assinado em **PAdES** (CAdES dentro do PDF). O CPF só aparece para o próprio trabalhador
  e para quem acompanha a equipe dele.
- **Fiscalização** (tela do RH): situação (INPI, certificado, local, CPF de todos), dados do empregador e download.

## Consequências
- A regra "CPF só como hash" do `CLAUDE.md` passa a ser "hash para login + cópia cifrada só para os documentos".
- Marcações anteriores à fase 8 ganham o tipo 7 (em ordem de NSR) na primeira geração de AFD.
- Formato do hash (hexadecimal minúsculo, concatenação dos campos como aparecem no arquivo) e quem assina
  (desenvolvedor ou empregador) precisam de confirmação jurídica antes da primeira fiscalização.
