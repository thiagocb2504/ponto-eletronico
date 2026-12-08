import { Loja, useLoja } from './loja';

export type PreferenciaTema = 'claro' | 'escuro' | 'sistema';
const CHAVE = 'ponto.tema';
const consulta = () => window.matchMedia?.('(prefers-color-scheme: dark)');

/** Tema claro ou escuro, ambos na paleta Pistachio. "sistema" segue a configuração do Windows/Ubuntu. */
export const tema = new Loja<PreferenciaTema>(lerPreferencia());

/** Atributo no <html> que liga o CSS da transição em persianas só durante a troca. */
export const ATRIBUTO_TRANSICAO = 'transicaoTema';

type DocumentoComTransicao = Document & {
  startViewTransition?: (atualizar: () => void) => { finished: Promise<void> };
};

/**
 * Troca o tema. Se o tema visível muda, revela o novo em "persianas": a View Transitions API fotografa a tela
 * antiga e o novo tema aparece por faixas verticais (CSS em estilos.css). Sem suporte no navegador ou com
 * "reduzir movimento" ligado, a troca é instantânea.
 */
export function definirTema(preferencia: PreferenciaTema): void {
  const antes = temaEfetivo();
  const aplicar = () => {
    localStorage.setItem(CHAVE, preferencia);
    tema.set(preferencia);
    aplicarTema();
  };
  const doc = document as DocumentoComTransicao;
  const reduzirMovimento = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (temaEfetivo(preferencia) === antes || !doc.startViewTransition || reduzirMovimento) {
    aplicar();
    return;
  }
  const raiz = document.documentElement;
  raiz.dataset[ATRIBUTO_TRANSICAO] = 'persianas';
  const transicao = doc.startViewTransition(aplicar);
  transicao.finished.finally(() => {
    delete raiz.dataset[ATRIBUTO_TRANSICAO];
  });
}

export function temaEfetivo(preferencia = tema.get()): 'claro' | 'escuro' {
  if (preferencia === 'sistema') {
    return consulta()?.matches ? 'escuro' : 'claro';
  }
  return preferencia;
}

/** Põe data-tema no <html>; o CSS troca as variáveis. Chamado antes do primeiro render. */
export function aplicarTema(): void {
  const efetivo = temaEfetivo();
  document.documentElement.dataset.tema = efetivo;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', efetivo === 'escuro' ? '#0B170B' : '#1B3B1A');
}

export function observarSistema(): void {
  consulta()?.addEventListener?.('change', () => {
    if (tema.get() === 'sistema') {
      aplicarTema();
    }
  });
}

export function useTema(): PreferenciaTema {
  return useLoja(tema);
}

function lerPreferencia(): PreferenciaTema {
  const v = localStorage.getItem(CHAVE);
  return v === 'claro' || v === 'escuro' || v === 'sistema' ? v : 'sistema';
}
