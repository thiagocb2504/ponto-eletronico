/**
 * Prova de vida e enquadramento: lógica pura (sem câmera nem modelos), testada em prova-de-vida.test.ts.
 * As medidas vêm do MediaPipe Face Landmarker: 478 pontos normalizados (0–1) e "blendshapes" (ex.: eyeBlinkLeft).
 */

export interface Ponto { x: number; y: number }

/** Índices dos pontos do MediaPipe Face Mesh usados aqui. */
export const P = {
  nariz: 1,
  olhoDirExterno: 33, olhoDirInterno: 133,
  olhoEsqInterno: 362, olhoEsqExterno: 263,
  testa: 10, queixo: 152, rostoDir: 234, rostoEsq: 454,
} as const;

export interface Medida {
  rostos: number;
  /** Largura do rosto em fração da largura do quadro. */
  tamanho: number;
  /**
   * Quão fora do centro está o rosto, numa elipse de tolerância (1 = na borda da tolerância). Mais folgada na
   * vertical: na webcam o rosto costuma ficar mais baixo, e a moldura oval corta as laterais do vídeo.
   */
  descentralizado: number;
  /** Giro da cabeça: 0 = de frente; ±0,3 = bem virado. */
  giro: number;
  /** Olhos fechados (0–1), média dos dois. */
  piscada: number;
}

export function medir(pontos: Ponto[] | undefined, rostos: number, piscadaEsq = 0, piscadaDir = 0): Medida {
  if (!pontos || pontos.length < 468) {
    return { rostos, tamanho: 0, descentralizado: 1, giro: 0, piscada: 0 };
  }
  const p = (i: number) => pontos[i]!;
  const largura = Math.abs(p(P.rostoEsq).x - p(P.rostoDir).x);
  const cx = (p(P.rostoEsq).x + p(P.rostoDir).x) / 2;
  const cy = (p(P.testa).y + p(P.queixo).y) / 2;
  const meioOlhos = { x: (p(P.olhoDirExterno).x + p(P.olhoEsqExterno).x) / 2 };
  const entreOlhos = Math.hypot(p(P.olhoEsqExterno).x - p(P.olhoDirExterno).x, p(P.olhoEsqExterno).y - p(P.olhoDirExterno).y) || 1;
  return {
    rostos,
    tamanho: largura,
    descentralizado: Math.hypot((cx - 0.5) / 0.18, (cy - 0.5) / 0.25),
    giro: (p(P.nariz).x - meioOlhos.x) / entreOlhos,
    piscada: (piscadaEsq + piscadaDir) / 2,
  };
}

export type Desafio = 'piscar' | 'virar';
export type Fase = 'posicionar' | Desafio | 'capturar' | 'concluido';

export interface EstadoProva {
  fase: Fase;
  desafios: Desafio[];
  /** Sub-etapa do desafio atual (ex.: olhos já fecharam, cabeça já virou). */
  meio: boolean;
  /** Desde quando o rosto está bem enquadrado (ms). */
  enquadradoDesde: number | null;
  /** Quantos quadros de frente já foram aceitos para captura. */
  capturas: number;
  aviso: string;
}

export const LIMITES = {
  tamanhoMin: 0.28, tamanhoMax: 0.75, descentralizadoMax: 1, estavelMs: 400,
  piscadaFechado: 0.5, piscadaAberto: 0.25, giroVirado: 0.22, giroFrente: 0.08,
};

export function iniciarProva(desafios: Desafio[]): EstadoProva {
  return { fase: 'posicionar', desafios, meio: false, enquadradoDesde: null, capturas: 0, aviso: 'Centralize o rosto no contorno' };
}

/** Sorteia a ordem dos desafios (uma foto parada não pisca nem vira a cabeça). */
export function sortearDesafios(quantos: 1 | 2, aleatorio = Math.random): Desafio[] {
  const todos: Desafio[] = aleatorio() < 0.5 ? ['piscar', 'virar'] : ['virar', 'piscar'];
  return todos.slice(0, quantos);
}

/** Problema de enquadramento, ou null se está bom. */
export function problemaDeEnquadramento(m: Medida): string | null {
  if (m.rostos === 0) return 'Nenhum rosto encontrado. Olhe para a câmera.';
  if (m.rostos > 1) return 'Há mais de um rosto. Fique sozinho na frente da câmera.';
  if (m.tamanho < LIMITES.tamanhoMin) return 'Aproxime-se um pouco da câmera.';
  if (m.tamanho > LIMITES.tamanhoMax) return 'Afaste-se um pouco da câmera.';
  if (m.descentralizado > LIMITES.descentralizadoMax) return 'Centralize o rosto no contorno.';
  return null;
}

const INSTRUCAO: Record<Fase, string> = {
  posicionar: 'Centralize o rosto no contorno',
  piscar: 'Pisque os olhos devagar',
  virar: 'Vire o rosto para um lado e volte',
  capturar: 'Olhe para a câmera, quase pronto…',
  concluido: 'Pronto',
};

/**
 * Avança a prova de vida com uma nova medida. Ordem: enquadrar (estável por 400 ms) → desafios sorteados →
 * capturar `capturasNecessarias` quadros de frente. Sair do enquadramento no meio volta para "posicionar".
 */
export function avancar(e: EstadoProva, m: Medida, agora: number, capturasNecessarias: number): { estado: EstadoProva; capturar: boolean } {
  if (e.fase === 'concluido') return { estado: e, capturar: false };
  const problema = problemaDeEnquadramento(m);
  if (problema && !(e.fase === 'virar' && m.rostos === 1)) {
    // Virando a cabeça o rosto "encolhe" e sai do centro: só exige estar sozinho na imagem.
    return { estado: { ...e, fase: e.fase === 'capturar' ? 'capturar' : e.fase === 'posicionar' ? 'posicionar' : e.fase, enquadradoDesde: null, aviso: problema }, capturar: false };
  }

  switch (e.fase) {
    case 'posicionar': {
      const desde = e.enquadradoDesde ?? agora;
      if (agora - desde >= LIMITES.estavelMs) {
        const [primeiro] = e.desafios;
        const fase = primeiro ?? 'capturar';
        return { estado: { ...e, fase, meio: false, enquadradoDesde: desde, aviso: INSTRUCAO[fase] }, capturar: false };
      }
      return { estado: { ...e, enquadradoDesde: desde, aviso: 'Segure assim…' }, capturar: false };
    }
    case 'piscar':
    case 'virar': {
      const ok = e.fase === 'piscar'
        ? (e.meio ? m.piscada < LIMITES.piscadaAberto : m.piscada > LIMITES.piscadaFechado)
        : (e.meio ? Math.abs(m.giro) < LIMITES.giroFrente : Math.abs(m.giro) > LIMITES.giroVirado);
      if (!ok) return { estado: { ...e, aviso: INSTRUCAO[e.fase] }, capturar: false };
      if (!e.meio) return { estado: { ...e, meio: true, aviso: e.fase === 'piscar' ? 'Agora abra os olhos' : 'Agora volte a olhar para a câmera' }, capturar: false };
      const resto = e.desafios.slice(e.desafios.indexOf(e.fase) + 1);
      const fase: Fase = resto[0] ?? 'capturar';
      return { estado: { ...e, fase, meio: false, aviso: INSTRUCAO[fase] }, capturar: false };
    }
    case 'capturar': {
      const deFrente = Math.abs(m.giro) < LIMITES.giroFrente && m.piscada < LIMITES.piscadaAberto;
      if (!deFrente) return { estado: { ...e, aviso: 'Olhe direto para a câmera, de olhos abertos' }, capturar: false };
      const capturas = e.capturas + 1;
      const fim = capturas >= capturasNecessarias;
      return { estado: { ...e, capturas, fase: fim ? 'concluido' : 'capturar', aviso: fim ? INSTRUCAO.concluido : INSTRUCAO.capturar }, capturar: true };
    }
  }
}

/** Média elemento a elemento de vários vetores (reduz ruído de um quadro só). */
export function mediaVetores(vetores: number[][]): number[] {
  const n = vetores.length;
  return vetores[0]!.map((_, i) => vetores.reduce((s, v) => s + v[i]!, 0) / n);
}

export function distancia(a: number[], b: number[]): number {
  return Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]!) ** 2, 0));
}

/**
 * Recorte alinhado do rosto para a rede de reconhecimento: gira para deixar os olhos na horizontal e recorta um
 * quadrado em volta do contorno do rosto (mesma regra no cadastro e no login, que é o que importa).
 */
export function recorteAlinhado(pontos: Ponto[], largura: number, altura: number) {
  const px = (i: number) => ({ x: pontos[i]!.x * largura, y: pontos[i]!.y * altura });
  const olhoD = { x: (px(P.olhoDirExterno).x + px(P.olhoDirInterno).x) / 2, y: (px(P.olhoDirExterno).y + px(P.olhoDirInterno).y) / 2 };
  const olhoE = { x: (px(P.olhoEsqExterno).x + px(P.olhoEsqInterno).x) / 2, y: (px(P.olhoEsqExterno).y + px(P.olhoEsqInterno).y) / 2 };
  const angulo = Math.atan2(olhoE.y - olhoD.y, olhoE.x - olhoD.x);
  const centro = { x: (px(P.rostoDir).x + px(P.rostoEsq).x) / 2, y: (px(P.testa).y + px(P.queixo).y) / 2 };
  const lado = Math.max(Math.hypot(px(P.rostoEsq).x - px(P.rostoDir).x, px(P.rostoEsq).y - px(P.rostoDir).y),
    Math.hypot(px(P.queixo).x - px(P.testa).x, px(P.queixo).y - px(P.testa).y)) * 1.1;
  return { centro, angulo, lado };
}
