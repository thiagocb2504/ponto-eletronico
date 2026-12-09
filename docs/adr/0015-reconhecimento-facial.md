# 0015 — Reconhecimento facial no navegador

- **Status**: Aceita (pendente: parecer jurídico e RIPD antes do piloto)
- **Data**: 2026-12-07

## Decisão
- **Tudo no navegador do computador autorizado** (RF17). A câmera liga só no cadastro e no login. Cada quadro vira
  medidas e, no fim, um vetor de 128 números (embedding). **Nenhuma imagem é gravada ou enviada.**
- **Verificação 1:1**, não identificação 1:N: o computador autorizado já diz quem deveria estar ali; o servidor
  compara o vetor só com o template dessa pessoa (`POST /api/auth/facial`). Limiar: distância euclidiana ≤ 0,5
  (`PONTO_LIMIAR_FACIAL`), mais rígido que o usual 0,6.
- **Prova de vida** (contra foto e vídeo): enquadrar → desafio sorteado (piscar e/ou virar o rosto e voltar) →
  capturas só de frente e de olhos abertos. Cadastro: 2 desafios + 5 amostras.
- **Login sem gesto (prova de vida passiva, decisão do dono do projeto em 08/12/2026)**: o colaborador só olha para a
  câmera. Durante ~2 s o navegador observa e captura 3 quadros na mesma janela. Conta como vivo: piscada espontânea,
  movimento do olhar (pálpebras, olhar para baixo e para os lados: variação ≥ 0,35) ou relevo do rosto (resíduo do
  melhor ajuste afim entre quadros ≥ 1,5% da largura do rosto; uma folha plana continua quase afim). Sem sinal
  (ex.: foto), pede uma piscada, descarta os quadros e captura de novo. Calibração com câmera simulada: foto parada
  0 / 0; foto balançando forte na mão, janelas de 8 a 25 quadros, até 0,17 / 0,0075 (folga de 2×). Olhar para cima,
  apertar os olhos e sobrancelhas ficaram de fora: a foto inclinada os "imita" (até 0,22). Limiares em
  `LIMITES` (`nucleo/prova-de-vida.ts`); em desenvolvimento o console mostra os dois números de cada tentativa,
  para recalibrar com rostos reais no piloto.
- **Template cifrado**: AES-256-GCM com a chave `PONTO_CHAVE_BIOMETRIA` (fora do banco e do git). O id do
  colaborador é o dado autenticado da cifra (um template copiado para outra linha não decifra). O RH não vê nem
  baixa o template.
- **Consentimento**: termo exibido antes do cadastro; `consentimento_em` gravado; sem aceite não há cadastro.
- **Direitos do titular**: o colaborador apaga em "Meu rosto"; o RH também pode; o desligamento elimina.
- PIN, CPF e RG continuam sempre disponíveis.

## Modelos e licenças (verificado em 07/12/2026)
| Peça | Licença | Uso |
|------|---------|-----|
| MediaPipe Face Landmarker (`@mediapipe/tasks-vision` + `face_landmarker.task`) | Apache-2.0 | Detecção, 478 pontos e piscada (blendshapes) |
| face-api (`@vladmandic/face-api`) — **só** `face_recognition_model` | Código MIT; pesos = ResNet do dlib, declarados em domínio público (CC0) pelo autor | Vetor de 128 números |
| Recorte alinhado | Código próprio | Olhos na horizontal, recorte 150×150 |

**Descartados**: `shape_predictor_68` do dlib (dataset iBUG 300-W **proíbe uso comercial**) e os modelos de
detecção/68 pontos do face-api (origem dos dados de treino não declarada). O `face-api` original e o fork estão
arquivados; se precisar de manutenção, trocar a rede de reconhecimento por outra com licença comercial clara.
**Pendência jurídica**: a proveniência das fotos de treino do ResNet do dlib (FaceScrub, VGG, web) não é documentada.

## Verificação feita
Com retratos de domínio público (duas fotos de cada pessoa), no Chromium: mesma pessoa 0,30–0,40; pessoas
diferentes 0,82–0,86. Câmera simulada com foto parada: enquadra e para no desafio (não passa da prova de vida).

## Requisitos e limites
- Precisa de **WebGL** no navegador (o MediaPipe usa mesmo no modo CPU). Sem WebGL, o login oferece o PIN.
- Modelos: ~24 MB (baixados uma vez e guardados em cache pelo navegador), gerados por `npm run modelos`
  (o `.task` é conferido por SHA-256). CSP do Caddy ganhou `'wasm-unsafe-eval'` (WebAssembly, não `eval`).
- A prova de vida roda no navegador: um invasor com o token do computador **e** o vetor da pessoa poderia pular a
  câmera. Mitigações: o vetor nunca é exposto (não fica em log nem volta da API) e o token é do computador da
  própria pessoa. Para risco maior, avaliar prova de vida passiva (anti-spoofing) com modelo de licença comercial.
- Meta de 3 s: modelos pré-carregados e GPU "aquecida" na tela de login; com GPU real, cada análise leva
  dezenas de ms. Medir no piloto (taxa de falsa rejeição e tempo), como pede o gate da fase 4.
