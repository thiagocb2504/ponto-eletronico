// Prepara os modelos do reconhecimento facial em public/modelos (fora do git: são ~24 MB).
// - MediaPipe Face Landmarker (Apache-2.0): wasm do pacote @mediapipe/tasks-vision + modelo .task baixado do
//   repositório oficial do Google, conferido por SHA-256.
// - face-api (MIT), SÓ a rede de reconhecimento (ResNet do dlib, CC0). Não copiamos os modelos de detecção e de
//   68 pontos: a origem dos dados de treino deles é incerta ou proíbe uso comercial (ver ADR 0015).
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const DESTINO = 'public/modelos';
const TAREFA = {
  url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  sha256: '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff',
  arquivo: `${DESTINO}/face_landmarker.task`,
};

mkdirSync(`${DESTINO}/mediapipe`, { recursive: true });
mkdirSync(`${DESTINO}/face-api`, { recursive: true });

for (const arquivo of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  copyFileSync(`node_modules/@mediapipe/tasks-vision/wasm/${arquivo}`, `${DESTINO}/mediapipe/${arquivo}`);
}
for (const arquivo of ['face_recognition_model-weights_manifest.json', 'face_recognition_model.bin']) {
  copyFileSync(`node_modules/@vladmandic/face-api/model/${arquivo}`, `${DESTINO}/face-api/${arquivo}`);
}

const sha = (dados) => createHash('sha256').update(dados).digest('hex');
if (!existsSync(TAREFA.arquivo) || sha(readFileSync(TAREFA.arquivo)) !== TAREFA.sha256) {
  const resposta = await fetch(TAREFA.url);
  if (!resposta.ok) throw new Error(`Falha ao baixar o modelo do MediaPipe: HTTP ${resposta.status}`);
  const dados = Buffer.from(await resposta.arrayBuffer());
  if (sha(dados) !== TAREFA.sha256) throw new Error('Modelo do MediaPipe com SHA-256 diferente do esperado: abortando.');
  writeFileSync(TAREFA.arquivo, dados);
}
console.log('Modelos do reconhecimento facial prontos em', DESTINO);
