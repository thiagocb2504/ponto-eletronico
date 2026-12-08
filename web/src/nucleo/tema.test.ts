import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { definirTema, temaEfetivo } from './tema';

function simularMidia(consultas: Record<string, boolean>) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: consultas[q] ?? false, addEventListener: () => undefined }));
}

describe('tema claro e escuro', () => {
  beforeEach(() => {
    localStorage.clear();
    simularMidia({});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete (document as { startViewTransition?: unknown }).startViewTransition;
  });

  it('aplica no <html> e lembra a escolha', () => {
    definirTema('escuro');
    expect(document.documentElement.dataset.tema).toBe('escuro');
    expect(localStorage.getItem('ponto.tema')).toBe('escuro');
    definirTema('claro');
    expect(document.documentElement.dataset.tema).toBe('claro');
  });

  it('"sistema" segue a configuração do computador', () => {
    simularMidia({ '(prefers-color-scheme: dark)': true });
    expect(temaEfetivo('sistema')).toBe('escuro');
    simularMidia({ '(prefers-color-scheme: dark)': false });
    expect(temaEfetivo('sistema')).toBe('claro');
  });

  it('troca em persianas pela View Transitions API e limpa o atributo no fim', async () => {
    definirTema('claro');
    let fim!: () => void;
    const iniciar = vi.fn((atualizar: () => void) => {
      expect(document.documentElement.dataset.transicaoTema).toBe('persianas');
      atualizar();
      return { finished: new Promise<void>((r) => { fim = r; }) };
    });
    Object.assign(document, { startViewTransition: iniciar });

    definirTema('escuro');

    expect(iniciar).toHaveBeenCalledOnce();
    expect(document.documentElement.dataset.tema).toBe('escuro');
    fim();
    await Promise.resolve();
    await Promise.resolve();
    expect(document.documentElement.dataset.transicaoTema).toBeUndefined();
  });

  it('sem animação com "reduzir movimento", sem suporte, ou quando o tema visível não muda', () => {
    definirTema('claro');
    const iniciar = vi.fn();
    Object.assign(document, { startViewTransition: iniciar });

    definirTema('sistema'); // sistema = claro aqui: nada visível muda
    simularMidia({ '(prefers-reduced-motion: reduce)': true });
    definirTema('escuro');

    expect(iniciar).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.tema).toBe('escuro');
  });
});
