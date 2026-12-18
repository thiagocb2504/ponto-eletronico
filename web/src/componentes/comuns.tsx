import { ReactNode, useEffect } from 'react';
import { iniciais, tomDoAvatar } from '../nucleo/dia';
import { definirTema, PreferenciaTema, useTema } from '../nucleo/tema';
import { IconeAlerta, IconeCheck, IconeInfo, IconeLua, IconeMonitor, IconeSol } from './icones';
import { Dica, DicaInfo } from './Dica';

export function useTitulo(titulo: string): void {
  useEffect(() => {
    document.title = `${titulo} · Ponto`;
  }, [titulo]);
}

export function Marca({ subtitulo = true, lado = 34 }: { subtitulo?: boolean; lado?: number }) {
  return (
    <div className="marca">
      <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" width={lado} height={lado} />
      <div>Ponto{subtitulo && <small>Gestão de jornada</small>}</div>
    </div>
  );
}

export function Avatar({ nome, tamanho }: { nome?: string; tamanho?: 'p' | 'g' }) {
  return <span className={`avatar${tamanho ? ` ${tamanho}` : ''}`} data-tom={tomDoAvatar(nome)} aria-hidden="true">{iniciais(nome)}</span>;
}

const OPCOES: { valor: PreferenciaTema; rotulo: string; Icone: () => ReactNode }[] = [
  { valor: 'claro', rotulo: 'Tema claro', Icone: IconeSol },
  { valor: 'escuro', rotulo: 'Tema escuro', Icone: IconeLua },
  { valor: 'sistema', rotulo: 'Seguir o sistema', Icone: IconeMonitor },
];

/** Tema por ícones (sol, lua, monitor), com rótulo acessível e dica ao passar o mouse. */
export function SeletorTema() {
  const atual = useTema();
  return (
    <div className="segmentado seletor-tema" role="radiogroup" aria-label="Tema">
      {OPCOES.map(({ valor, rotulo, Icone }) => (
        <Dica key={valor} conteudo={rotulo} rotulo>
          <button type="button" role="radio" aria-checked={atual === valor} aria-label={rotulo} onClick={() => definirTema(valor)}>
            <Icone />
          </button>
        </Dica>
      ))}
    </div>
  );
}

/** Botão único que alterna claro ↔ escuro (barra do celular). */
export function AlternarTema() {
  const atual = useTema();
  const escuro = atual === 'escuro' || (atual === 'sistema' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  return (
    <Dica conteudo={escuro ? 'Usar tema claro' : 'Usar tema escuro'} rotulo lado="baixo">
      <button type="button" className="botao-icone" aria-label={escuro ? 'Usar tema claro' : 'Usar tema escuro'}
        onClick={() => definirTema(escuro ? 'claro' : 'escuro')}>
        {escuro ? <IconeSol /> : <IconeLua />}
      </button>
    </Dica>
  );
}

const ICONE_MSG = { ok: IconeCheck, erro: IconeAlerta, aviso: IconeAlerta, info: IconeInfo };

export function Mensagem({ tipo, children }: { tipo: 'ok' | 'erro' | 'aviso' | 'info'; children: ReactNode }) {
  const Icone = ICONE_MSG[tipo];
  return (
    <div className={tipo} role={tipo === 'erro' ? 'alert' : 'status'}>
      <Icone />
      <div>{children}</div>
    </div>
  );
}

export function Vazio({ icone, children }: { icone: ReactNode; children: ReactNode }) {
  return <div className="vazio">{icone}<div>{children}</div></div>;
}

/** Indicador (stat tile): rótulo, valor, detalhe opcional e medidor opcional (0–1). */
export function Kpi({ rotulo, valor, detalhe, medidor, delta, explicacao }: {
  rotulo: string; valor: ReactNode; detalhe?: ReactNode; medidor?: number; delta?: { texto: string; tipo: 'positivo' | 'negativo' | 'neutro' };
  explicacao?: { conteudo: ReactNode; detalhe?: ReactNode };
}) {
  return (
    <div className="kpi">
      <div className="kpi-rotulo">{rotulo}{explicacao && <DicaInfo sobre={rotulo} conteudo={explicacao.conteudo} detalhe={explicacao.detalhe} />}</div>
      <div className="linha"><div className="kpi-valor">{valor}</div>{delta && <span className={`delta ${delta.tipo}`}>{delta.texto}</span>}</div>
      {medidor !== undefined && (
        <div className="medidor" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(medidor * 100)}>
          <span style={{ width: `${Math.min(100, Math.max(0, medidor * 100))}%` }} />
        </div>
      )}
      {detalhe && <div className="kpi-detalhe">{detalhe}</div>}
    </div>
  );
}
