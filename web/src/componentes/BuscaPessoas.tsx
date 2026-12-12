import { KeyboardEvent, ReactNode, useId, useMemo, useRef, useState } from 'react';
import { Avatar } from './comuns';
import { IconeBusca, IconeX } from './icones';

export interface PessoaBusca {
  id: string;
  nome: string;
  matricula: string;
  /** Texto curto ao lado (ex.: "Trabalhando desde 08:00"). */
  detalhe?: string;
  /** Classe do ponto de situação (trabalhando, almoco, encerrado, sem). */
  situacao?: string;
}

const normalizar = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
export const MAXIMO_SUGESTOES = 6;

/**
 * Ordena as sugestões: primeiro quem tem o nome começando pelo que foi digitado, depois quem tem um sobrenome
 * começando por ele, depois matrícula começando por ele e, por fim (a partir de 2 letras), quem só contém o texto.
 * Com uma letra só, aparecem apenas as pessoas com aquela inicial. Lógica pura, testada.
 */
export function sugerir(pessoas: PessoaBusca[], texto: string): PessoaBusca[] {
  const t = normalizar(texto.trim());
  if (!t) return [];
  const nota = (p: PessoaBusca) => {
    const nome = normalizar(p.nome);
    if (nome.startsWith(t)) return 0;
    if (nome.split(/\s+/).some((parte) => parte.startsWith(t))) return 1;
    if (p.matricula.startsWith(t)) return 2;
    if (t.length > 1 && (nome.includes(t) || p.matricula.includes(t))) return 3;
    return 9;
  };
  return pessoas.map((p) => ({ p, n: nota(p) })).filter((x) => x.n < 9)
    .sort((a, b) => a.n - b.n || a.p.nome.localeCompare(b.p.nome, 'pt-BR'))
    .map((x) => x.p);
}

/** Onde destacar: início do nome, início de um sobrenome ou, por fim, qualquer trecho. -1 se não casou. */
export function posicaoDoDestaque(nome: string, texto: string): number {
  const n = normalizar(nome);
  const t = normalizar(texto.trim());
  if (!t) return -1;
  if (n.startsWith(t)) return 0;
  const sobrenome = n.indexOf(` ${t}`);
  return sobrenome >= 0 ? sobrenome + 1 : n.indexOf(t);
}

/** Tirar acentos não muda o tamanho do texto em português, então a posição vale no nome original. */
function Destaque({ nome, texto }: { nome: string; texto: string }): ReactNode {
  const i = posicaoDoDestaque(nome, texto);
  if (i < 0) return nome;
  const fim = i + texto.trim().length;
  return <>{nome.slice(0, i)}<mark>{nome.slice(i, fim)}</mark>{nome.slice(fim)}</>;
}

/**
 * Campo de busca por nome ou matrícula com sugestões (padrão ARIA "combobox"): a lista filtra a tela enquanto
 * você digita e mostra até 6 pessoas; setas escolhem, Enter abre a pessoa, Esc fecha.
 */
export function BuscaPessoas({ valor, aoMudar, pessoas, aoEscolher, variante, placeholder = 'Buscar por nome ou matrícula' }: {
  valor: string;
  aoMudar: (texto: string) => void;
  pessoas: PessoaBusca[];
  aoEscolher: (p: PessoaBusca) => void;
  variante?: 'heroi';
  placeholder?: string;
}) {
  const id = useId();
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const campo = useRef<HTMLInputElement>(null);
  const todas = useMemo(() => sugerir(pessoas, valor), [pessoas, valor]);
  const lista = todas.slice(0, MAXIMO_SUGESTOES);
  const mostrar = aberto && valor.trim().length > 0;

  function escolher(p: PessoaBusca | undefined) {
    if (!p) return;
    setAberto(false);
    aoEscolher(p);
  }

  function teclado(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAberto(true); setAtivo((a) => Math.min(lista.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAtivo((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' && mostrar && lista[ativo]) { e.preventDefault(); escolher(lista[ativo]); }
    else if (e.key === 'Escape') { if (mostrar) { e.preventDefault(); setAberto(false); } else aoMudar(''); }
  }

  return (
    <div className={`busca busca-sugestoes${variante === 'heroi' ? ' busca-heroi' : ''}${mostrar ? ' aberta' : ''}`}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setAberto(false); }}>
      <IconeBusca />
      <input ref={campo} type="search" role="combobox" placeholder={placeholder} aria-label="Buscar pessoa" value={valor} autoComplete="off"
        aria-expanded={mostrar} aria-controls={`${id}-lista`} aria-autocomplete="list"
        aria-activedescendant={mostrar && lista[ativo] ? `${id}-p-${ativo}` : undefined}
        onChange={(e) => { aoMudar(e.target.value); setAberto(true); setAtivo(0); }}
        onFocus={() => setAberto(true)} onKeyDown={teclado} />
      {valor && (
        <button type="button" className="busca-limpar" aria-label="Limpar busca" onClick={() => { aoMudar(''); campo.current?.focus(); }}><IconeX /></button>
      )}
      {mostrar && (
        <div className="sugestoes-pessoas">
          <ul id={`${id}-lista`} role="listbox" aria-label="Pessoas encontradas">
            {lista.map((p, i) => (
              <li key={p.id} id={`${id}-p-${i}`} role="option" aria-selected={i === ativo} className={i === ativo ? 'ativa' : undefined}
                onPointerEnter={() => setAtivo(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => escolher(p)}>
                <span className="sugestao-avatar"><Avatar nome={p.nome} tamanho="p" />{p.situacao && <i className={`ponto-estado ${p.situacao}`} />}</span>
                <span className="sugestao-texto">
                  <strong><Destaque nome={p.nome} texto={valor} /></strong>
                  <small>Matrícula {p.matricula}{p.detalhe ? ` · ${p.detalhe}` : ''}</small>
                </span>
                <kbd aria-hidden="true">{i === ativo ? 'Enter' : ''}</kbd>
              </li>
            ))}
          </ul>
          <div className="sugestoes-rodape">
            {lista.length === 0 ? 'Ninguém com esse nome ou matrícula.'
              : todas.length > lista.length ? `Mostrando ${lista.length} de ${todas.length}. Continue digitando para filtrar.`
                : `${todas.length} ${todas.length === 1 ? 'pessoa' : 'pessoas'} · ↑↓ para escolher, Enter para abrir`}
          </div>
        </div>
      )}
    </div>
  );
}
