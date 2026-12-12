import { CSSProperties, ReactNode, RefObject, useCallback, useEffect, useRef, useState } from 'react';

/** Largura mínima do painel largo (calendário); igual a .morph.largo em estilos.css. */
const LARGURA_PAINEL_LARGO = 316;
/** Duração do fechamento (precisa casar com a animação "morph-fechar" em estilos.css). */
export const DURACAO_FECHAR_MS = 190;
/** Área visível em volta do campo: a janela ou o container com rolagem mais próximo (ex.: a gaveta). */
function areaVisivel(el: HTMLElement): { topo: number; base: number; direita: number } {
  let topo = 0;
  let base = window.innerHeight;
  let direita = window.innerWidth;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o === 'auto' || o === 'scroll') {
      const r = p.getBoundingClientRect();
      topo = Math.max(topo, r.top);
      base = Math.min(base, r.bottom);
      direita = Math.min(direita, r.right);
      break;
    }
  }
  return { topo, base, direita };
}

export interface Morph {
  aberto: boolean;
  /** Ainda na tela (inclui a animação de fechar). */
  montado: boolean;
  fechando: boolean;
  paraCima: boolean;
  /** Painel largo encostado à direita do campo (sem espaço para crescer para a direita). */
  aDireita: boolean;
  raiz: RefObject<HTMLDivElement | null>;
  gatilho: RefObject<HTMLButtonElement | null>;
  abrir: () => void;
  fechar: (devolverFoco?: boolean) => void;
  alternar: () => void;
  /** Geometria do gatilho para a animação nascer exatamente dele. */
  estilo: CSSProperties;
}

/**
 * Estado do efeito "morph" (inspirado no Morph Select do beui.dev, feito em CSS próprio, sem Motion): o gatilho
 * vira o painel como uma superfície só, que cresce ao abrir e encolhe de volta ao fechar. Fecha clicando fora
 * ou com Esc; abre para cima quando não há espaço embaixo. Sem animação com "reduzir movimento".
 */
/** @param alturaPainel altura que o painel costuma precisar: sem esse espaço embaixo (e com espaço em cima), abre para cima. */
export function useMorph(alturaPainel = 380): Morph {
  const [aberto, setAberto] = useState(false);
  const [fechando, setFechando] = useState(false);
  const [paraCima, setParaCima] = useState(false);
  const [aDireita, setADireita] = useState(false);
  const [geometria, setGeometria] = useState({ largura: 0, altura: 0 });
  const raiz = useRef<HTMLDivElement>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const timer = useRef<number>(undefined);

  const fechar = useCallback((devolverFoco = true) => {
    if (!aberto) return;
    setAberto(false);
    const semMovimento = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (semMovimento) setFechando(false);
    else {
      setFechando(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setFechando(false), DURACAO_FECHAR_MS);
    }
    if (devolverFoco) gatilho.current?.focus();
  }, [aberto]);

  const abrir = useCallback(() => {
    const el = gatilho.current;
    if (el) {
      const r = el.getBoundingClientRect();
      const area = areaVisivel(el);
      setGeometria({ largura: r.width, altura: r.height });
      const embaixo = area.base - r.top;
      const emCima = r.bottom - area.topo;
      setParaCima(embaixo < alturaPainel && emCima > embaixo);
      setADireita(r.left + LARGURA_PAINEL_LARGO > area.direita - 8);
    }
    window.clearTimeout(timer.current);
    setFechando(false);
    setAberto(true);
  }, [alturaPainel]);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) fechar(false); };
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [aberto, fechar]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return {
    aberto, fechando, paraCima, aDireita, raiz, gatilho, abrir, fechar,
    montado: aberto || fechando,
    alternar: () => (aberto ? fechar() : abrir()),
    estilo: { '--gatilho-l': `${geometria.largura}px`, '--gatilho-a': `${geometria.altura}px` } as CSSProperties,
  };
}

/**
 * O painel que nasce do gatilho: o topo repete o gatilho (valor e seta virada), então abrir parece o mesmo
 * campo crescendo. O conteúdo entra logo depois, em cascata.
 */
export function PainelMorph({ morph, cabecalho, children, largo }: {
  morph: Morph; cabecalho: ReactNode; children: ReactNode; largo?: boolean;
}) {
  if (!morph.montado) return null;
  return (
    <div className={`morph${morph.fechando ? ' fechando' : ' abrindo'}${morph.paraCima ? ' para-cima' : ''}${largo ? ' largo' : ''}${largo && morph.aDireita ? ' a-direita' : ''}`} style={morph.estilo}
      aria-hidden={morph.fechando || undefined} inert={morph.fechando || undefined}>
      <div className="morph-cabecalho">{cabecalho}</div>
      <div className="morph-conteudo">{children}</div>
    </div>
  );
}

/** Seta do gatilho (gira quando o painel abre). */
export function SetaMorph() {
  return <svg className="seletor-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>;
}
