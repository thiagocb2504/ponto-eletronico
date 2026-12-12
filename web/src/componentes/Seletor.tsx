import type React from 'react';
import { KeyboardEvent, ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react';
import { PainelMorph, SetaMorph, useMorph } from './Morph';
import { IconeBusca, IconeCheck } from './icones';

export interface Opcao<T extends string> {
  valor: T;
  rotulo: string;
  /** Segunda linha, em tom mais suave (ex.: matrícula, versão). */
  detalhe?: string;
  icone?: ReactNode;
  /** Opções com o mesmo grupo aparecem juntas, sob um título. */
  grupo?: string;
}

interface Props<T extends string> {
  rotulo: string;
  valor: T;
  opcoes: Opcao<T>[];
  aoMudar: (valor: T) => void;
  desativado?: boolean;
  /** Mostra um campo de busca no topo da lista (bom para listas de pessoas). */
  comBusca?: boolean;
  ajuda?: ReactNode;
}

const normalizar = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/**
 * Seletor do sistema visual, no lugar do <select> nativo (que cada navegador desenha de um jeito): botão com o
 * valor atual e uma lista com ícones, grupos e busca opcional. Abre com o efeito "morph": o próprio campo cresce
 * e vira a lista, e encolhe de volta ao fechar (componentes/Morph.tsx). Padrão ARIA "listbox" com teclado completo:
 * setas, Home/End, Enter ou espaço para escolher, Esc para fechar e digitar a inicial para pular até ela.
 */
export function Seletor<T extends string>({ rotulo, valor, opcoes, aoMudar, desativado, comBusca, ajuda }: Props<T>) {
  const id = useId();
  const morph = useMorph();
  const aberto = morph.aberto;
  const [ativo, setAtivo] = useState(0);
  const [termo, setTermo] = useState('');
  const lista = useRef<HTMLUListElement>(null);
  const busca = useRef<HTMLInputElement>(null);
  const atual = opcoes.find((o) => o.valor === valor);

  const visiveis = useMemo(() => {
    const t = normalizar(termo.trim());
    return t ? opcoes.filter((o) => normalizar(`${o.rotulo} ${o.detalhe ?? ''}`).includes(t)) : opcoes;
  }, [opcoes, termo]);

  useEffect(() => {
    if (aberto) (comBusca ? busca.current : lista.current)?.focus();
  }, [aberto, comBusca]);

  useEffect(() => {
    lista.current?.querySelector<HTMLElement>(`[data-indice="${ativo}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [ativo]);

  function abrir() {
    if (desativado) return;
    setTermo('');
    setAtivo(Math.max(0, opcoes.findIndex((o) => o.valor === valor)));
    morph.abrir();
  }

  function escolher(o: Opcao<T> | undefined) {
    if (!o) return;
    aoMudar(o.valor);
    morph.fechar();
  }

  function teclado(e: KeyboardEvent) {
    if (!aberto) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key) && e.target === morph.gatilho.current) {
        e.preventDefault();
        abrir();
      }
      return;
    }
    const ultimo = visiveis.length - 1;
    if (e.key === 'ArrowDown') { e.preventDefault(); setAtivo((a) => Math.min(ultimo, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAtivo((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setAtivo(0); }
    else if (e.key === 'End') { e.preventDefault(); setAtivo(ultimo); }
    else if (e.key === 'Enter' || (e.key === ' ' && !comBusca)) { e.preventDefault(); escolher(visiveis[ativo]); }
    else if (e.key === 'Escape') { e.preventDefault(); morph.fechar(); }
    else if (e.key === 'Tab') morph.fechar(false);
    else if (!comBusca && e.key.length === 1) {
      // Digitar a inicial pula para a próxima opção que começa com ela.
      const letra = normalizar(e.key);
      const depois = visiveis.findIndex((o, i) => i > ativo && normalizar(o.rotulo).startsWith(letra));
      const primeiro = visiveis.findIndex((o) => normalizar(o.rotulo).startsWith(letra));
      const alvo = depois >= 0 ? depois : primeiro;
      if (alvo >= 0) setAtivo(alvo);
    }
  }

  const valorVisivel = (
    <>
      {atual?.icone && <span className="seletor-icone">{atual.icone}</span>}
      <span className="seletor-valor">{atual?.rotulo ?? 'Escolha'}{atual?.detalhe && <small>{atual.detalhe}</small>}</span>
      <SetaMorph />
    </>
  );

  let grupoAnterior: string | undefined;
  return (
    <div className={`seletor${aberto ? ' aberto' : ''}`} ref={morph.raiz} onKeyDown={teclado}>
      <span className="seletor-rotulo" id={`${id}-rotulo`}>{rotulo}</span>
      <div className="morph-ancora">
        <button ref={morph.gatilho} type="button" className="seletor-botao" disabled={desativado} aria-haspopup="listbox" aria-expanded={aberto}
          aria-labelledby={`${id}-rotulo ${id}-valor`} onClick={() => (aberto ? morph.fechar() : abrir())}>
          <span className="sr-only" id={`${id}-valor`}>{atual?.rotulo ?? 'Escolha'}</span>
          <span className="seletor-conteudo" aria-hidden="true">{valorVisivel}</span>
        </button>
        <PainelMorph morph={morph} cabecalho={<button type="button" className="seletor-botao morph-topo" tabIndex={-1} aria-hidden="true" onClick={() => morph.fechar()}>{valorVisivel}</button>}>
          {comBusca && (
            <div className="seletor-busca">
              <IconeBusca />
              <input ref={busca} value={termo} placeholder="Digite para filtrar" aria-label={`Filtrar ${rotulo.toLowerCase()}`}
                aria-controls={`${id}-lista`} aria-activedescendant={visiveis[ativo] ? `${id}-op-${ativo}` : undefined}
                onChange={(e) => { setTermo(e.target.value); setAtivo(0); }} />
            </div>
          )}
          <ul ref={lista} id={`${id}-lista`} className="seletor-lista" role="listbox" aria-labelledby={`${id}-rotulo`} tabIndex={-1}
            aria-activedescendant={visiveis[ativo] ? `${id}-op-${ativo}` : undefined}>
            {visiveis.map((o, i) => {
              const titulo = o.grupo && o.grupo !== grupoAnterior ? o.grupo : null;
              grupoAnterior = o.grupo;
              return (
                <li key={o.valor} role="presentation" style={{ '--i': i } as React.CSSProperties}>
                  {titulo && <span className="seletor-grupo" aria-hidden="true">{titulo}</span>}
                  <div id={`${id}-op-${i}`} data-indice={i} role="option" aria-selected={o.valor === valor}
                    className={`seletor-opcao${i === ativo ? ' ativa' : ''}`}
                    onPointerEnter={() => setAtivo(i)} onClick={() => escolher(o)}>
                    {o.icone && <span className="seletor-icone">{o.icone}</span>}
                    <span className="seletor-texto">{o.rotulo}{o.detalhe && <small>{o.detalhe}</small>}</span>
                    {o.valor === valor && <IconeCheck />}
                  </div>
                </li>
              );
            })}
            {visiveis.length === 0 && <li className="seletor-vazio" role="presentation">Nada encontrado</li>}
          </ul>
        </PainelMorph>
      </div>
      {ajuda && <span className="ajuda">{ajuda}</span>}
    </div>
  );
}
