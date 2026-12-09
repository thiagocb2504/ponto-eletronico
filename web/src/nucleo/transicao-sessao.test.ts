import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { origemDe, transicaoDeSessao } from './transicao-sessao';

describe('animação de entrar e sair', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete (document as { startViewTransition?: unknown }).startViewTransition;
  });

  it('marca o tipo e a origem do círculo durante a transição e limpa no fim', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    let fim!: () => void;
    const raiz = document.documentElement;
    const durante: Record<string, string | undefined> = {};
    const atualizar = vi.fn(() => {
      durante.tipo = raiz.dataset.transicaoSessao;
      durante.x = raiz.style.getPropertyValue('--origem-x');
      durante.y = raiz.style.getPropertyValue('--origem-y');
    });
    Object.assign(document, {
      startViewTransition: (f: () => void) => { f(); return { finished: new Promise<void>((r) => { fim = r; }) }; },
    });

    await transicaoDeSessao('entrar', { x: 120, y: 340 }, atualizar);

    expect(atualizar).toHaveBeenCalledOnce();
    expect(durante).toEqual({ tipo: 'entrar', x: '120px', y: '340px' });
    fim();
    await vi.runAllTimersAsync();
    expect(raiz.dataset.transicaoSessao).toBeUndefined();
    expect(raiz.style.getPropertyValue('--origem-x')).toBe('');
  });

  it('com "reduzir movimento" ou sem suporte, só faz a troca', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)' }));
    const iniciar = vi.fn();
    Object.assign(document, { startViewTransition: iniciar });
    const atualizar = vi.fn();

    await transicaoDeSessao('sair', null, atualizar);

    expect(atualizar).toHaveBeenCalledOnce();
    expect(iniciar).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.transicaoSessao).toBeUndefined();
  });

  it('a origem é o centro do elemento clicado', () => {
    const el = document.createElement('button');
    el.getBoundingClientRect = () => ({ left: 100, top: 50, width: 40, height: 20 }) as DOMRect;
    expect(origemDe(el)).toEqual({ x: 120, y: 60 });
    expect(origemDe(null)).toBeNull();
  });
});
