import {
  cloneElement, CSSProperties, FocusEvent, KeyboardEvent, PointerEvent, ReactElement, ReactNode, Ref, useCallback, useEffect,
  useId, useLayoutEffect, useRef, useState,
} from 'react';
import { createPortal } from 'react-dom';

/**
 * Dica (tooltip). Implementação própria do comportamento de referência (beui.dev/components/motion/tooltip):
 * - abre após 120 ms com o mouse parado; no foco por teclado abre na hora;
 * - "pula o atraso" entre vizinhos: se outra dica está aberta ou fechou há menos de 300 ms, abre na hora e sem
 *   animação; só uma fica aberta por vez;
 * - fecha ao sair, ao clicar, com Esc, ao rolar a página ou ao redimensionar;
 * - troca de lado quando não cabe e nunca sai da tela; a seta aponta para o centro do elemento;
 * - acessível: role="tooltip" + aria-describedby; com `rotulo`, o texto já é o nome do botão (aria-label) e a
 *   dica fica aria-hidden para não ser lida duas vezes.
 * Toque não abre dica (um dedo não "passa por cima"): no celular o texto importante já está visível.
 */

export type Lado = 'cima' | 'baixo' | 'esquerda' | 'direita';

const ATRASO_MS = 120;
const PULO_MS = 300;
const VAO = 8;
const MARGEM = 8;

let abertaAgora: { fechar: () => void } | null = null;
let ultimoFechamento = 0;

interface Props {
  conteudo: ReactNode;
  /** Linha secundária, em tom mais suave. */
  detalhe?: ReactNode;
  /** Atalho de teclado exibido como tecla. */
  atalho?: string;
  lado?: Lado;
  /** O conteúdo repete o aria-label do elemento (botões só com ícone). */
  rotulo?: boolean;
  desativada?: boolean;
  children: ReactElement<Record<string, unknown>>;
}

interface Posicao { x: number; y: number; lado: Lado; seta: number }

export function Dica({ conteudo, detalhe, atalho, lado = 'cima', rotulo = false, desativada = false, children }: Props) {
  const id = useId();
  const gatilho = useRef<HTMLElement | null>(null);
  const caixa = useRef<HTMLDivElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const suprimida = useRef(false);
  const eu = useRef({ fechar: () => undefined as void });
  const [aberta, setAberta] = useState(false);
  const [instantanea, setInstantanea] = useState(false);
  const [posicao, setPosicao] = useState<Posicao | null>(null);

  const fechar = useCallback(() => {
    window.clearTimeout(timer.current);
    setAberta((estava) => {
      if (estava) ultimoFechamento = Date.now();
      return false;
    });
    setPosicao(null);
    if (abertaAgora === eu.current) abertaAgora = null;
  }, []);
  eu.current.fechar = fechar;

  const abrirAgora = useCallback((semAnimacao: boolean) => {
    if (abertaAgora && abertaAgora !== eu.current) abertaAgora.fechar();
    abertaAgora = eu.current;
    setInstantanea(semAnimacao);
    setAberta(true);
  }, []);

  const pedirAbertura = useCallback((imediata: boolean) => {
    if (desativada || suprimida.current) return;
    const quente = (abertaAgora !== null && abertaAgora !== eu.current) || Date.now() - ultimoFechamento < PULO_MS;
    window.clearTimeout(timer.current);
    if (quente || imediata) abrirAgora(quente);
    else timer.current = window.setTimeout(() => abrirAgora(false), ATRASO_MS);
  }, [abrirAgora, desativada]);

  // Mede e posiciona depois de renderizar (antes de pintar): troca de lado se não couber e prende na tela.
  useLayoutEffect(() => {
    if (!aberta || !gatilho.current || !caixa.current) return;
    const r = gatilho.current.getBoundingClientRect();
    const { width: w, height: h } = caixa.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cabe: Record<Lado, boolean> = {
      cima: r.top - h - VAO >= MARGEM, baixo: r.bottom + h + VAO <= vh - MARGEM,
      esquerda: r.left - w - VAO >= MARGEM, direita: r.right + w + VAO <= vw - MARGEM,
    };
    const oposto: Record<Lado, Lado> = { cima: 'baixo', baixo: 'cima', esquerda: 'direita', direita: 'esquerda' };
    const final = cabe[lado] ? lado : cabe[oposto[lado]] ? oposto[lado] : 'cima';
    const prender = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
    let x: number;
    let y: number;
    let seta: number;
    if (final === 'cima' || final === 'baixo') {
      x = prender(r.left + r.width / 2 - w / 2, MARGEM, vw - w - MARGEM);
      y = final === 'cima' ? r.top - h - VAO : r.bottom + VAO;
      seta = prender(r.left + r.width / 2 - x, 12, w - 12);
    } else {
      x = final === 'esquerda' ? r.left - w - VAO : r.right + VAO;
      y = prender(r.top + r.height / 2 - h / 2, MARGEM, vh - h - MARGEM);
      seta = prender(r.top + r.height / 2 - y, 10, h - 10);
    }
    setPosicao({ x, y, lado: final, seta });
  }, [aberta, lado, conteudo, detalhe]);

  // Enquanto aberta: Esc, rolagem e redimensionamento fecham.
  useEffect(() => {
    if (!aberta) return;
    const tecla = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') fechar(); };
    window.addEventListener('keydown', tecla);
    window.addEventListener('scroll', fechar, true);
    window.addEventListener('resize', fechar);
    window.addEventListener('blur', fechar);
    return () => {
      window.removeEventListener('keydown', tecla);
      window.removeEventListener('scroll', fechar, true);
      window.removeEventListener('resize', fechar);
      window.removeEventListener('blur', fechar);
    };
  }, [aberta, fechar]);

  useEffect(() => () => {
    window.clearTimeout(timer.current);
    if (abertaAgora === eu.current) abertaAgora = null;
  }, []);

  useEffect(() => { if (desativada) fechar(); }, [desativada, fechar]);

  const props = children.props as Record<string, ((e: never) => void) | undefined>;
  const encadear = <E,>(nome: string, nosso: (e: E) => void) => (e: E) => {
    nosso(e);
    (props[nome] as ((e: E) => void) | undefined)?.(e);
  };
  const refOriginal = (children.props as { ref?: Ref<HTMLElement> }).ref;

  const elemento = cloneElement(children, {
    ref: (no: HTMLElement | null) => {
      gatilho.current = no;
      if (typeof refOriginal === 'function') refOriginal(no);
      else if (refOriginal && typeof refOriginal === 'object') (refOriginal as { current: HTMLElement | null }).current = no;
    },
    onPointerEnter: encadear('onPointerEnter', (e: PointerEvent) => { if (e.pointerType === 'mouse' || e.pointerType === 'pen') pedirAbertura(false); }),
    onPointerLeave: encadear('onPointerLeave', () => { suprimida.current = false; fechar(); }),
    onPointerDown: encadear('onPointerDown', () => { suprimida.current = true; fechar(); }),
    onFocus: encadear('onFocus', (e: FocusEvent<HTMLElement>) => { if (focoPorTeclado(e.currentTarget)) pedirAbertura(true); }),
    onBlur: encadear('onBlur', () => fechar()),
    onKeyDown: encadear('onKeyDown', (e: KeyboardEvent) => { if (e.key === 'Escape' && aberta) fechar(); }),
    'aria-describedby': aberta && !rotulo ? [props['aria-describedby'], id].filter(Boolean).join(' ') : props['aria-describedby'],
  });

  const estilo: CSSProperties = posicao
    ? { left: posicao.x, top: posicao.y, ['--seta' as string]: `${posicao.seta}px` }
    : { left: 0, top: 0, visibility: 'hidden' };

  return (
    <>
      {elemento}
      {aberta && createPortal(
        <div ref={caixa} id={id} role="tooltip" aria-hidden={rotulo || undefined} data-lado={posicao?.lado ?? lado}
          className={`dica${posicao && !instantanea ? ' animada' : ''}`} style={estilo}>
          <div className="dica-texto">
            <span>{conteudo}</span>
            {detalhe && <span className="dica-detalhe">{detalhe}</span>}
          </div>
          {atalho && <kbd>{atalho}</kbd>}
          <span className="dica-seta" aria-hidden="true" />
        </div>,
        document.body,
      )}
    </>
  );
}

/** Foco que veio do teclado (Tab), não de clique. Navegadores sem :focus-visible contam como teclado. */
function focoPorTeclado(el: HTMLElement): boolean {
  try {
    return el.matches(':focus-visible');
  } catch {
    return true;
  }
}

/** Ícone "i" focável para explicar um indicador ou campo. */
export function DicaInfo({ conteudo, detalhe, sobre, lado = 'cima' }: { conteudo: ReactNode; detalhe?: ReactNode; sobre: string; lado?: Lado }) {
  return (
    <Dica conteudo={conteudo} detalhe={detalhe} lado={lado}>
      <button type="button" className="botao-info" aria-label={`Sobre: ${sobre}`}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" />
        </svg>
      </button>
    </Dica>
  );
}
