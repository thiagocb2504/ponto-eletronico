import { describe, expect, it } from 'vitest';
import { avancar, distancia, iniciarProva, Medida, mediaVetores, problemaDeEnquadramento, sortearDesafios } from './prova-de-vida';

const boa = (extra: Partial<Medida> = {}): Medida => ({ rostos: 1, tamanho: 0.4, descentralizado: 0.05, giro: 0, piscada: 0.05, ...extra });

/** Roda uma sequência de medidas e devolve o estado final e quantas capturas foram pedidas. */
function rodar(desafios: ('piscar' | 'virar')[], medidas: Medida[], capturas = 2) {
  let e = iniciarProva(desafios);
  let pedidas = 0;
  medidas.forEach((m, i) => {
    const r = avancar(e, m, i * 100, capturas);
    e = r.estado;
    if (r.capturar) pedidas++;
  });
  return { e, pedidas };
}

describe('prova de vida', () => {
  it('enquadra, pisca e captura de frente', () => {
    const { e, pedidas } = rodar(['piscar'], [
      boa(), boa(), boa(), boa(), boa(), // 400 ms estável
      boa({ piscada: 0.8 }), boa({ piscada: 0.05 }), // fecha e abre
      boa(), boa(),
    ]);
    expect(e.fase).toBe('concluido');
    expect(pedidas).toBe(2);
  });

  it('virar exige ir para o lado e voltar ao centro', () => {
    const { e } = rodar(['virar'], [boa(), boa(), boa(), boa(), boa(), boa({ giro: 0.3, tamanho: 0.2 }), boa({ giro: 0.02 })], 1);
    expect(e.fase).toBe('capturar');
  });

  it('foto parada não passa: sem piscar, fica no desafio', () => {
    const { e, pedidas } = rodar(['piscar', 'virar'], Array.from({ length: 40 }, () => boa()));
    expect(e.fase).toBe('piscar');
    expect(pedidas).toBe(0);
  });

  it('dois rostos ou rosto longe bloqueiam e explicam', () => {
    expect(problemaDeEnquadramento(boa({ rostos: 2 }))).toMatch(/mais de um rosto/);
    expect(problemaDeEnquadramento(boa({ tamanho: 0.1 }))).toMatch(/Aproxime/);
    expect(problemaDeEnquadramento(boa({ rostos: 0 }))).toMatch(/Nenhum rosto/);
    expect(problemaDeEnquadramento(boa())).toBeNull();
    expect(problemaDeEnquadramento(boa({ descentralizado: 1.2 }))).toMatch(/Centralize/);
  });

  it('captura só de frente e de olhos abertos', () => {
    const { e, pedidas } = rodar([], [boa(), boa(), boa(), boa(), boa(), boa({ giro: 0.2 }), boa({ piscada: 0.9 }), boa()], 1);
    expect(pedidas).toBe(1);
    expect(e.fase).toBe('concluido');
  });

  it('sorteia a ordem dos desafios', () => {
    expect(sortearDesafios(2, () => 0.1)).toEqual(['piscar', 'virar']);
    expect(sortearDesafios(2, () => 0.9)).toEqual(['virar', 'piscar']);
    expect(sortearDesafios(1, () => 0.9)).toEqual(['virar']);
  });

  it('média e distância de vetores', () => {
    expect(mediaVetores([[0, 2], [2, 4]])).toEqual([1, 3]);
    expect(distancia([0, 0], [3, 4])).toBe(5);
  });
});

describe('enquadramento medido nos pontos do rosto', async () => {
  const { medir } = await import('./prova-de-vida');
  const pontos = (cx: number, cy: number) => {
    const p = Array.from({ length: 478 }, () => ({ x: cx, y: cy }));
    p[234] = { x: cx - 0.19, y: cy }; p[454] = { x: cx + 0.19, y: cy };
    p[10] = { x: cx, y: cy - 0.31 }; p[152] = { x: cx, y: cy + 0.31 };
    p[33] = { x: cx - 0.1, y: cy - 0.1 }; p[263] = { x: cx + 0.1, y: cy - 0.1 }; p[1] = { x: cx, y: cy };
    return p;
  };
  it('rosto um pouco abaixo do centro (comum na webcam) ainda vale; muito deslocado, não', () => {
    // Medido de um quadro real: centro em (0,60; 0,67)
    expect(medir(pontos(0.6, 0.67), 1).descentralizado).toBeLessThan(1);
    expect(medir(pontos(0.8, 0.5), 1).descentralizado).toBeGreaterThan(1);
  });
});
