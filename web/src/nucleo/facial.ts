import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { FORMAS_VIDA, medir, Medida, Ponto, PONTOS_VIDA, recorteAlinhado } from './prova-de-vida';

/**
 * Motor do reconhecimento facial, todo no navegador (RF17). Carregado sob demanda (os modelos somam ~24 MB):
 * - MediaPipe Face Landmarker (Apache-2.0): acha o rosto, 478 pontos e o quanto os olhos estão fechados;
 * - face-api (MIT), só a rede de reconhecimento (ResNet do dlib, CC0): transforma o rosto alinhado num vetor de
 *   128 números. A imagem nunca sai do computador; só o vetor vai ao servidor (ADR 0015).
 */
interface Motor {
  marcador: FaceLandmarker;
  descrever: (recorte: HTMLCanvasElement) => Promise<number[]>;
  /** O delegate de GPU do MediaPipe falhou e caímos para CPU (WebGL continua sendo necessário). */
  semGpu: boolean;
}

/** O MediaPipe precisa de WebGL mesmo no modo CPU. Sem ele, o rosto não funciona: o login oferece o PIN. */
export class SemSuporteFacial extends Error {
  constructor() {
    super('Este navegador não tem aceleração gráfica (WebGL) ligada, necessária para o reconhecimento facial. Use o PIN.');
    this.name = 'SemSuporteFacial';
  }
}

type Fonte = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;

let motor: Promise<Motor> | null = null;

export function carregarMotor(): Promise<Motor> {
  motor ??= (async () => {
    if (!temWebGl()) throw new SemSuporteFacial();
    const [{ FaceLandmarker, FilesetResolver }, faceapi] = await Promise.all([
      import('@mediapipe/tasks-vision'),
      import('@vladmandic/face-api'),
    ]);
    const arquivos = await FilesetResolver.forVisionTasks(`${import.meta.env.BASE_URL}modelos/mediapipe`);
    const opcoes = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: `${import.meta.env.BASE_URL}modelos/face_landmarker.task`, delegate },
      runningMode: 'VIDEO' as const,
      numFaces: 2,
      outputFaceBlendshapes: true,
    });
    let semGpu = false;
    const marcador = await FaceLandmarker.createFromOptions(arquivos, opcoes('GPU')).catch(() => {
      semGpu = true;
      return FaceLandmarker.createFromOptions(arquivos, opcoes('CPU'));
    });
    // O tfjs embutido no face-api tem esses métodos, mas a tipagem exportada não os declara.
    const tf = faceapi.tf as unknown as { setBackend: (b: string) => Promise<boolean>; ready: () => Promise<void> };
    await tf.setBackend('webgl').catch(() => tf.setBackend('cpu'));
    await tf.ready();
    await faceapi.nets.faceRecognitionNet.loadFromUri(`${import.meta.env.BASE_URL}modelos/face-api`);
    const descrever = async (recorte: HTMLCanvasElement) => {
      const vetor = await faceapi.computeFaceDescriptor(recorte);
      return Array.from(Array.isArray(vetor) ? vetor[0]! : vetor);
    };
    // Aquece a GPU: a primeira inferência compila os shaders (segundos). Feito aqui, sai do tempo do login.
    const vazio = document.createElement('canvas');
    vazio.width = 150;
    vazio.height = 150;
    await descrever(vazio).catch(() => undefined);
    return { marcador, descrever, semGpu };
  })().catch((erro) => {
    motor = null;
    throw erro;
  });
  return motor;
}

/** Começa a baixar os modelos em segundo plano (ex.: ao abrir o login no computador autorizado). */
export function preaquecerMotor(): void {
  const ocioso = (window as { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 300));
  ocioso(() => void carregarMotor().catch(() => undefined));
}

export interface Analise { medida: Medida; pontos?: Ponto[] }

export function dimensoes(fonte: Fonte): [number, number] {
  if (fonte instanceof HTMLVideoElement) return [fonte.videoWidth, fonte.videoHeight];
  if (fonte instanceof HTMLImageElement) return [fonte.naturalWidth, fonte.naturalHeight];
  return [fonte.width, fonte.height];
}

export function temWebGl(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

export function analisar(m: Motor, fonte: Fonte, instante: number): Analise {
  const r = m.marcador.detectForVideo(fonte, instante);
  const pontos = r.faceLandmarks[0];
  const forma = r.faceBlendshapes?.[0]?.categories ?? [];
  const valor = (nome: string) => forma.find((c) => c.categoryName === nome)?.score ?? 0;
  const medida = medir(pontos, r.faceLandmarks.length, valor('eyeBlinkLeft'), valor('eyeBlinkRight'));
  if (pontos && r.faceLandmarks.length === 1) {
    medida.amostra = { pontos: PONTOS_VIDA.map((i) => ({ x: pontos[i]!.x, y: pontos[i]!.y })), formas: FORMAS_VIDA.map(valor) };
  }
  return { medida, pontos };
}

/** Recorta o rosto alinhado (150×150, olhos na horizontal) e calcula o vetor de 128 números. */
export async function descritor(m: Motor, fonte: Fonte, pontos: Ponto[], tela?: HTMLCanvasElement): Promise<number[]> {
  const canvas = tela ?? document.createElement('canvas');
  canvas.width = 150;
  canvas.height = 150;
  const ctx = canvas.getContext('2d')!;
  const [w, h] = dimensoes(fonte);
  const { centro, angulo, lado } = recorteAlinhado(pontos, w, h);
  ctx.save();
  ctx.translate(75, 75);
  ctx.rotate(-angulo);
  ctx.scale(150 / lado, 150 / lado);
  ctx.drawImage(fonte, -centro.x, -centro.y);
  ctx.restore();
  return m.descrever(canvas);
}
