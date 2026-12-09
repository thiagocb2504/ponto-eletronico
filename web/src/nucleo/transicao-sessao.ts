/**
 * Animação de entrar e sair (View Transitions API, só CSS — ver bloco "Entrar e sair" em estilos.css).
 * - entrar: o app se revela num círculo que cresce a partir de onde a pessoa clicou; o login recua e desfoca;
 *   a logo voa do painel da marca para o menu.
 * - sair: o app se fecha num círculo até o botão de sair; o login surge por trás.
 * Sem suporte no navegador ou com "reduzir movimento", só executa a troca.
 */
export type TipoTransicao = 'entrar' | 'sair';
export interface Origem { x: number; y: number }

export const ATRIBUTO_SESSAO = 'transicaoSessao';
const DURACAO_LIMPEZA_MS = 1200;

type DocumentoComTransicao = Document & {
  startViewTransition?: (atualizar: () => Promise<void> | void) => { finished: Promise<void> };
};

/** Centro de um elemento na tela (de onde o círculo nasce ou para onde ele fecha). */
export function origemDe(el: Element | null | undefined): Origem | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
}

export async function transicaoDeSessao(tipo: TipoTransicao, origem: Origem | null, atualizar: () => Promise<void> | void): Promise<void> {
  const doc = document as DocumentoComTransicao;
  const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (!doc.startViewTransition || reduzir) {
    await atualizar();
    return;
  }
  const raiz = document.documentElement;
  const o = origem ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  raiz.style.setProperty('--origem-x', `${o.x}px`);
  raiz.style.setProperty('--origem-y', `${o.y}px`);
  raiz.dataset[ATRIBUTO_SESSAO] = tipo;
  const limpar = () => {
    delete raiz.dataset[ATRIBUTO_SESSAO];
    raiz.style.removeProperty('--origem-x');
    raiz.style.removeProperty('--origem-y');
  };
  try {
    const transicao = doc.startViewTransition(atualizar);
    // A cascata de entrada da primeira tela usa o atributo; ele sai depois que tudo terminou.
    void transicao.finished.finally(() => setTimeout(limpar, tipo === 'entrar' ? 250 : 0));
    setTimeout(limpar, DURACAO_LIMPEZA_MS + 600); // garantia, se "finished" não resolver
  } catch {
    limpar();
    await atualizar();
  }
}
