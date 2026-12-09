# RIPD — Reconhecimento facial no registro de ponto (RASCUNHO)

> Rascunho técnico para o encarregado de dados (DPO) e o jurídico completarem. **Não usar no piloto antes da
> aprovação.** Base: LGPD arts. 5º II, 11, 18, 38 e 46.

## 1. Descrição do tratamento
- **Finalidade**: confirmar a identidade de quem registra o ponto no computador de trabalho autorizado
  (prevenção de fraude no registro de jornada).
- **Titulares**: colaboradores que optarem pelo login facial. É opcional: PIN, CPF e RG continuam disponíveis.
- **Dados**: vetor numérico do rosto (5 amostras de 128 números), data do consentimento. **Não** há foto, vídeo
  nem imagem armazenada ou transmitida.
- **Onde é processado**: a imagem, só no navegador do computador autorizado; o vetor vai ao servidor por HTTPS.
- **Armazenamento**: PostgreSQL, cifrado (AES-256-GCM), chave fora do banco.
- **Retenção**: enquanto o titular mantiver o cadastro; eliminado no pedido do titular, pelo RH, ou no
  desligamento. *(Prazo a confirmar com o jurídico.)*

## 2. Base legal (a confirmar)
- Art. 11, I (consentimento específico e destacado), registrado no cadastro; e/ou
- Art. 11, II, "g" (prevenção à fraude e segurança do titular em processos de identificação).
- Por ser relação de emprego, avaliar se o consentimento é livre: a alternativa por PIN sem prejuízo ajuda.

## 3. Necessidade e proporcionalidade
- Verificação 1:1 (não há busca do rosto em uma base de todos).
- Sem câmera contínua: liga só no login e no cadastro.
- Coleta mínima: vetor, sem imagem; o RH não vê nem baixa o vetor.

## 4. Riscos e medidas
| Risco | Probabilidade / impacto | Medidas |
|-------|-------------------------|---------|
| Vazamento do banco | Baixa / alto | Cifra AES-GCM, chave separada, vetor não reversível em foto de forma trivial, backup cifrado (a fazer) |
| Fraude com foto ou vídeo | Média / médio | Prova de vida: desafio sorteado no cadastro; no login, passiva (piscada, olhar ou relevo) com piscada pedida se faltar sinal; alternativa por PIN registra em auditoria |
| Falsa rejeição (luz, óculos, boné) | Média / baixo | 5 amostras no cadastro, refazer cadastro, PIN sempre disponível |
| Viés do modelo entre grupos | Desconhecida / médio | Medir taxa de falha por grupo no piloto; limiar ajustável |
| Uso para outra finalidade | Baixa / alto | Código não expõe o vetor; política escrita; auditoria de acessos |
| Licença do modelo | Baixa / médio | Apenas modelos Apache-2.0 e CC0; ver ADR 0015 |

## 5. Direitos do titular
Acesso (ver situação em "Meu rosto"), eliminação (botão "Apagar" ou pedido ao RH), revogação do consentimento
(apagar o cadastro), informação (termo exibido antes do cadastro).

## 6. Pendências antes do piloto
- [ ] Parecer do jurídico sobre a base legal e a retenção.
- [ ] Revisão do texto do termo de consentimento.
- [ ] Política de uso de equipamento e biometria assinada.
- [ ] Medir no piloto: taxa de falsa rejeição, tempo de login e falhas por grupo.
