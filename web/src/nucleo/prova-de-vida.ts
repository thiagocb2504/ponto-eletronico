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
  /** Pontos e expressões deste quadro, para a prova de vida passiva (só no login). */
  amostra?: Amostra;
}

/** Um quadro para a prova de vida passiva: alguns pontos do rosto e as expressões dos olhos e sobrancelhas. */
export interface Amostra { pontos: Ponto[]; formas: number[] }

/**
 * Expressões (blendshapes do MediaPipe) que mudam sozinhas num rosto vivo: as pálpebras e o olhar, que corre da
 * instrução para a câmera. Medido com foto balançando na mão (calibração no ADR 0015): nessas a foto varia
 * no máximo 0,17. Ficaram de fora olhar para cima, apertar os olhos e sobrancelhas, que a foto inclinada "imita"
 * (variam até 0,22 só com a perspectiva).
 */
export const FORMAS_VIDA = [
  'eyeBlinkLeft', 'eyeBlinkRight', 'eyeLookDownLeft', 'eyeLookDownRight',
  'eyeLookInLeft', 'eyeLookInRight', 'eyeLookOutLeft', 'eyeLookOutRight',
] as const;

/** Pontos do contorno, olhos, nariz e boca (um a cada 6 dos 468): bastam para medir a deformação do rosto. */
export const PONTOS_VIDA: number[] = Array.from({ length: 78 }, (_, i) => i * 6);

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
export type Fase = 'posicionar' | 'observar' | Desafio | 'capturar' | 'concluido';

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
  /** Login: em vez de pedir um gesto, observa o rosto e só pede uma piscada se não houver sinal de vida. */
  passiva: boolean;
  observandoDesde: number | null;
  amostras: Amostra[];
  /** Piscou sozinho durante a observação (fechou e reabriu os olhos). */
  piscouNatural: boolean;
}

export const LIMITES = {
  tamanhoMin: 0.28, tamanhoMax: 0.75, descentralizadoMax: 1, estavelMs: 400,
  piscadaFechado: 0.5, piscadaAberto: 0.25, giroVirado: 0.22, giroFrente: 0.08,
  /**
   * Prova passiva: tempo de observação e limiares. Foto parada: 0 e 0. Foto balançando forte na mão (janelas de
   * 8 a 25 quadros): expressões até 0,17 e deformação até 0,0075. Limiares com folga de 2 vezes.
   */
  observarMs: 2000, variacaoFormas: 0.35, deformacao: 0.015,
};

/**
 * @param passiva login: confere a vida sem pedir gesto (observa ~2 s); só cai para "piscar" se não houver sinal.
 */
export function iniciarProva(desafios: Desafio[], passiva = false): EstadoProva {
  return {
    fase: 'posicionar', desafios, meio: false, enquadradoDesde: null, capturas: 0, aviso: 'Centralize o rosto no contorno',
    passiva, observandoDesde: null, amostras: [], piscouNatural: false,
  };
}

export interface SinalVida {
  /** Maior variação (máx − mín) de uma expressão das pálpebras ou do olhar durante a observação. */
  variacaoFormas: number;
  /**
   * Quanto o rosto se deforma além do que uma folha plana se deforma: resíduo do melhor ajuste afim entre o
   * primeiro quadro e os demais, em fração da largura do rosto. Uma foto (plana) se move, gira e inclina, mas
   * continua quase afim; um rosto de verdade tem relevo (o nariz "anda" em relação ao contorno) e expressão.
   */
  deformacao: number;
}

export function sinalDeVida(amostras: Amostra[]): SinalVida {
  if (amostras.length < 3) return { variacaoFormas: 0, deformacao: 0 };
  let variacaoFormas = 0;
  for (let i = 0; i < amostras[0]!.formas.length; i++) {
    const v = amostras.map((a) => a.formas[i] ?? 0);
    variacaoFormas = Math.max(variacaoFormas, Math.max(...v) - Math.min(...v));
  }
  const base = amostras[0]!.pontos;
  const largura = Math.max(...base.map((p) => p.x)) - Math.min(...base.map((p) => p.x)) || 1;
  const residuos = amostras.slice(1).map((a) => residuoAfim(base, a.pontos) / largura).sort((a, b) => a - b);
  // Mediana: um quadro ruim do detector não decide sozinho.
  return { variacaoFormas, deformacao: residuos[Math.floor(residuos.length / 2)] ?? 0 };
}

export function pareceVivo(s: SinalVida): boolean {
  return s.variacaoFormas >= LIMITES.variacaoFormas || s.deformacao >= LIMITES.deformacao;
}

/** Raiz do erro quadrático médio do melhor ajuste afim (mínimos quadrados) que leva `de` em `para`. */
export function residuoAfim(de: Ponto[], para: Ponto[]): number {
  const n = Math.min(de.length, para.length);
  if (n < 3) return 0;
  // Equações normais: M·a = b, com M = Σ[x y 1]ᵀ[x y 1].
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const bx = [0, 0, 0];
  const by = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const v = [de[i]!.x, de[i]!.y, 1];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) M[r]![c]! += v[r]! * v[c]!;
      bx[r]! += v[r]! * para[i]!.x;
      by[r]! += v[r]! * para[i]!.y;
    }
  }
  const ax = resolver3(M, bx);
  const ay = resolver3(M, by);
  if (!ax || !ay) return 0;
  let soma = 0;
  for (let i = 0; i < n; i++) {
    const { x, y } = de[i]!;
    soma += (ax[0]! * x + ax[1]! * y + ax[2]! - para[i]!.x) ** 2 + (ay[0]! * x + ay[1]! * y + ay[2]! - para[i]!.y) ** 2;
  }
  return Math.sqrt(soma / n);
}

/** Sistema 3×3 pela regra de Cramer; null se for singular. */
function resolver3(m: number[][], b: number[]): number[] | null {
  const det = (a: number[][]) => a[0]![0]! * (a[1]![1]! * a[2]![2]! - a[1]![2]! * a[2]![1]!)
    - a[0]![1]! * (a[1]![0]! * a[2]![2]! - a[1]![2]! * a[2]![0]!)
    + a[0]![2]! * (a[1]![0]! * a[2]![1]! - a[1]![1]! * a[2]![0]!);
  const d = det(m);
  if (Math.abs(d) < 1e-12) return null;
  return [0, 1, 2].map((c) => det(m.map((linha, r) => linha.map((v, k) => (k === c ? b[r]! : v)))) / d);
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
  observar: 'Olhe para a câmera…',
  piscar: 'Pisque os olhos devagar',
  virar: 'Vire o rosto para um lado e volte',
  capturar: 'Olhe para a câmera, quase pronto…',
  concluido: 'Pronto',
};

/**
 * Avança a prova de vida com uma nova medida. Ordem: enquadrar (estável por 400 ms) → desafios sorteados →
 * capturar `capturasNecessarias` quadros de frente. Sair do enquadramento no meio volta para "posicionar".
 * Na prova passiva (login): enquadrar → observar (captura junto) → pronto; sem sinal de vida, piscar → capturar.
 * @param podeCapturar o chamador ainda não pode capturar (intervalo mínimo entre quadros): a captura espera.
 */
export function avancar(e: EstadoProva, m: Medida, agora: number, capturasNecessarias: number, podeCapturar = true): { estado: EstadoProva; capturar: boolean } {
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
        const fase: Fase = e.passiva ? 'observar' : primeiro ?? 'capturar';
        return { estado: { ...e, fase, meio: false, enquadradoDesde: desde, observandoDesde: agora, amostras: [], aviso: INSTRUCAO[fase] }, capturar: false };
      }
      return { estado: { ...e, enquadradoDesde: desde, aviso: 'Segure assim…' }, capturar: false };
    }
    case 'observar': {
      // Observa sem pedir nada e, ao mesmo tempo, captura os quadros de frente. Os quadros e a prova de vida
      // saem da mesma janela de tempo: não dá para "provar vida" com um rosto e capturar outro.
      const amostras = m.amostra ? [...e.amostras, m.amostra] : e.amostras;
      const fechou = e.meio || m.piscada > LIMITES.piscadaFechado;
      const piscouNatural = e.piscouNatural || (e.meio && m.piscada < LIMITES.piscadaAberto);
      const deFrente = Math.abs(m.giro) < LIMITES.giroFrente && m.piscada < LIMITES.piscadaAberto;
      const capturar = deFrente && podeCapturar && e.capturas < capturasNecessarias;
      const capturas = e.capturas + (capturar ? 1 : 0);
      const base = { ...e, amostras, meio: fechou && !piscouNatural, piscouNatural, capturas };
      if (agora - (e.observandoDesde ?? agora) < LIMITES.observarMs || capturas < capturasNecessarias) {
        return { estado: { ...base, aviso: INSTRUCAO.observar }, capturar };
      }
      if (piscouNatural || pareceVivo(sinalDeVida(amostras))) {
        return { estado: { ...base, fase: 'concluido', aviso: INSTRUCAO.concluido }, capturar };
      }
      // Sem sinal de vida (ex.: foto): pede uma piscada e descarta os quadros, que serão capturados de novo depois.
      return { estado: { ...base, fase: 'piscar', desafios: ['piscar'], meio: false, capturas: 0, amostras: [], aviso: INSTRUCAO.piscar }, capturar: false };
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
      if (!podeCapturar) return { estado: e, capturar: false };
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
