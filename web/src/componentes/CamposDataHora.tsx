import { useQuery } from '@tanstack/react-query';
import type React from 'react';
import { KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { api } from '../nucleo/api';
import { hoje as hojeNoFuso, nomeDoMes, somarDias } from '../nucleo/formato';
import { useFuso, useSessao } from '../nucleo/sessao';
import { IconeCalendario, IconeEsquerda, IconeDireita, IconeRelogio } from './icones';
import { PainelMorph, SetaMorph, useMorph } from './Morph';

const SEMANA = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const SEMANA_LONGA = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

/** AAAA-MM-DD → dd/mm/aaaa. */
export const paraBr = (iso: string) => (iso ? `${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

/** Texto digitado (com ou sem barras, ano com 2 ou 4 dígitos) → AAAA-MM-DD, ou null se não for uma data válida. */
export function lerDataBr(texto: string): string | null {
  const m = texto.trim().match(/^(\d{1,2})\D?(\d{1,2})\D?(\d{2}|\d{4})$/);
  if (!m) return null;
  const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3]!.length === 2 ? `20${m[3]}` : m[3])];
  const data = new Date(Date.UTC(a, mes - 1, d));
  if (data.getUTCFullYear() !== a || data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== d) return null;
  return `${a}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Máscara enquanto digita: só números, barras nos lugares certos. */
const mascaraData = (t: string) => t.replace(/\D/g, '').slice(0, 8).replace(/^(\d{2})(\d)/, '$1/$2').replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2');

/** As 42 células (6 semanas, segunda a domingo) do mês AAAA-MM. */
export function celulasDoMes(anoMes: string): string[] {
  const [a, m] = anoMes.split('-').map(Number);
  const primeiro = `${anoMes}-01`;
  const recuo = (new Date(Date.UTC(a!, m! - 1, 1)).getUTCDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => somarDias(primeiro, i - recuo));
}

const proxMes = (anoMes: string, n: number) => {
  const [a, m] = anoMes.split('-').map(Number);
  const d = new Date(Date.UTC(a!, m! - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** Mesmo dia no mês vizinho (31/01 + 1 mês = 28/02). */
export function mesmoDiaEm(iso: string, deltaMeses: number): string {
  const alvo = proxMes(iso.slice(0, 7), deltaMeses);
  const [a, m] = alvo.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a!, m!, 0)).getUTCDate();
  return `${alvo}-${String(Math.min(Number(iso.slice(8)), ultimo)).padStart(2, '0')}`;
}

const semanaDe = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;

/**
 * Campo de data do sistema, no lugar do <input type="date"> nativo (o calendário do navegador ignora o visual e a
 * semana brasileira). Abre com o efeito "morph". Semana começa na segunda, feriados da empresa marcados, intervalo
 * destacado (ex.: início e fim das férias) e teclado completo: setas, PageUp/PageDown (mês), Home/End (semana),
 * Enter escolhe, Esc fecha. Também aceita digitar a data (dd/mm/aaaa).
 */
export function CampoData({ rotulo, valor, aoMudar, min, max, inicioIntervalo, obrigatorio, desativado, placeholder = 'dd/mm/aaaa' }: {
  rotulo: string;
  valor: string;
  aoMudar: (iso: string) => void;
  min?: string;
  max?: string;
  /** Com o início de um período, os dias entre ele e o valor (ou o dia sob o mouse) ficam destacados. */
  inicioIntervalo?: string;
  obrigatorio?: boolean;
  desativado?: boolean;
  placeholder?: string;
}) {
  const id = useId();
  const fuso = useFuso();
  const logado = !!useSessao();
  const hojeData = hojeNoFuso(fuso);
  const morph = useMorph(480);
  const [mes, setMes] = useState((valor || hojeData).slice(0, 7));
  const [foco, setFoco] = useState(valor || hojeData);
  const [sobre, setSobre] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const grade = useRef<HTMLDivElement>(null);
  const ano = Number(mes.slice(0, 4));
  const calendario = useQuery({ queryKey: ['calendario', ano], queryFn: () => api.calendario(ano), enabled: logado && morph.aberto, staleTime: 3_600_000 });
  const feriados = useMemo(() => new Map((calendario.data?.feriados ?? []).map((f) => [f.data, f.nome])), [calendario.data]);
  const fora = (d: string) => (!!min && d < min) || (!!max && d > max);

  useEffect(() => {
    if (morph.aberto) grade.current?.querySelector<HTMLElement>(`[data-data="${foco}"]`)?.focus();
  }, [morph.aberto, foco, mes]);

  function abrir() {
    if (desativado) return;
    const base = valor || (inicioIntervalo && inicioIntervalo > hojeData ? inicioIntervalo : hojeData);
    setMes(base.slice(0, 7));
    setFoco(base);
    setTexto(paraBr(valor));
    morph.abrir();
  }

  function escolher(d: string) {
    if (fora(d)) return;
    aoMudar(d);
    morph.fechar();
  }

  function moverFoco(d: string) {
    setFoco(d);
    if (d.slice(0, 7) !== mes) setMes(d.slice(0, 7));
  }

  function tecladoGrade(e: KeyboardEvent) {
    const passos: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in passos) { e.preventDefault(); moverFoco(somarDias(foco, passos[e.key]!)); }
    else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      moverFoco(mesmoDiaEm(foco, e.key === 'PageUp' ? -1 : 1));
    }
    else if (e.key === 'Home') { e.preventDefault(); moverFoco(somarDias(foco, -semanaDe(foco))); }
    else if (e.key === 'End') { e.preventDefault(); moverFoco(somarDias(foco, 6 - semanaDe(foco))); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); escolher(foco); }
  }

  const fimIntervalo = inicioIntervalo ? (sobre && sobre >= inicioIntervalo ? sobre : valor) : '';
  const noIntervalo = (d: string) => !!inicioIntervalo && !!fimIntervalo && d > inicioIntervalo && d < fimIntervalo;
  const textoValor = valor ? `${paraBr(valor)} · ${SEMANA_LONGA[semanaDe(valor)]!.slice(0, 3)}` : placeholder;
  const gatilho = (
    <>
      <span className="seletor-icone"><IconeCalendario /></span>
      <span className={`seletor-valor${valor ? '' : ' sem-valor'}`}>{textoValor}</span>
      <SetaMorph />
    </>
  );

  return (
    <div className={`seletor campo-data${morph.aberto ? ' aberto' : ''}`} ref={morph.raiz}
      onKeyDown={(e) => { if (e.key === 'Escape' && morph.aberto) { e.preventDefault(); morph.fechar(); } }}>
      <span className="seletor-rotulo" id={`${id}-rotulo`}>{rotulo}{obrigatorio && <span className="sr-only"> (obrigatório)</span>}</span>
      <div className="morph-ancora">
        <button ref={morph.gatilho} type="button" className="seletor-botao" disabled={desativado} aria-haspopup="dialog" aria-expanded={morph.aberto}
          aria-labelledby={`${id}-rotulo ${id}-valor`} onClick={() => (morph.aberto ? morph.fechar() : abrir())}
          onKeyDown={(e) => { if (!morph.aberto && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); abrir(); } }}>
          <span className="sr-only" id={`${id}-valor`}>{valor ? paraBr(valor) : 'nenhuma data'}</span>
          <span className="seletor-conteudo" aria-hidden="true">{gatilho}</span>
        </button>
        <PainelMorph morph={morph} largo cabecalho={<button type="button" className="seletor-botao morph-topo" tabIndex={-1} aria-hidden="true" onClick={() => morph.fechar()}>{gatilho}</button>}>
          <div className="calendario-campo" role="dialog" aria-label={`Escolher ${rotulo.toLowerCase()}`}>
            <input className="digitar-data" value={texto} placeholder="Digite: dd/mm/aaaa" aria-label="Digitar a data" inputMode="numeric"
              onChange={(e) => {
                const t = mascaraData(e.target.value);
                setTexto(t);
                const d = lerDataBr(t);
                if (d) { setMes(d.slice(0, 7)); setFoco(d); }
              }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const d = lerDataBr(texto); if (d && !fora(d)) escolher(d); } }} />
            <div className="calendario-nav">
              <button type="button" className="botao-icone" aria-label="Mês anterior" onClick={() => setMes(proxMes(mes, -1))}><IconeEsquerda /></button>
              <strong aria-live="polite">{nomeDoMes(mes)} de {ano}</strong>
              <button type="button" className="botao-icone" aria-label="Próximo mês" onClick={() => setMes(proxMes(mes, 1))}><IconeDireita /></button>
            </div>
            <div className="calendario-grade" role="grid" aria-label={`${nomeDoMes(mes)} de ${ano}`} ref={grade} onKeyDown={tecladoGrade}
              onPointerLeave={() => setSobre(null)}>
              {SEMANA.map((s, i) => <span key={i} className="cal-semana" role="columnheader" aria-label={SEMANA_LONGA[i]}>{s}</span>)}
              {celulasDoMes(mes).map((d, i) => {
                const feriado = feriados.get(d);
                const classes = ['cal-dia', d.slice(0, 7) !== mes && 'outro-mes', i % 7 >= 5 && 'fds', d === hojeData && 'hoje', d === valor && 'escolhido',
                  d === inicioIntervalo && 'inicio-intervalo', noIntervalo(d) && 'no-intervalo', fimIntervalo && d === fimIntervalo && 'fim-intervalo',
                  feriado && 'feriado', fora(d) && 'fora'].filter(Boolean).join(' ');
                return (
                  <button key={d} type="button" role="gridcell" data-data={d} className={classes} tabIndex={d === foco ? 0 : -1}
                    aria-selected={d === valor} aria-disabled={fora(d) || undefined}
                    aria-label={`${Number(d.slice(8))} de ${nomeDoMes(d.slice(0, 7)).toLowerCase()}${feriado ? `, feriado: ${feriado}` : ''}${d === hojeData ? ', hoje' : ''}`}
                    onPointerEnter={() => setSobre(d)} onFocus={() => setFoco(d)} onClick={() => escolher(d)}>
                    {Number(d.slice(8))}
                  </button>
                );
              })}
            </div>
            {feriados.get(sobre ?? foco) && <p className="calendario-nota">{feriados.get(sobre ?? foco)}</p>}
            <div className="calendario-rodape">
              {!obrigatorio && <button type="button" className="botao fantasma pequeno" onClick={() => { aoMudar(''); morph.fechar(); }}>Limpar</button>}
              <button type="button" className="botao pequeno" disabled={fora(hojeData)} onClick={() => escolher(hojeData)}>Hoje</button>
            </div>
          </div>
        </PainelMorph>
      </div>
    </div>
  );
}

/** "HH:MM" → minutos do dia. */
const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Texto digitado ("8", "830", "08:30", "8h30") → HH:MM, ou null. */
export function lerHora(texto: string): string | null {
  const t = texto.trim().toLowerCase().replace('h', ':');
  const m = t.match(/^(\d{1,2})(?::?(\d{2}))?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2] ?? '0');
  return h <= 23 && mi <= 59 ? hhmm(h * 60 + mi) : null;
}

/**
 * Campo de hora do sistema, no lugar do <input type="time"> nativo: abre com o efeito "morph" em duas colunas
 * (horas e minutos de 5 em 5) e também aceita digitar ("8", "830", "8h30"). Com `max`, serve para durações
 * (ex.: horas abonadas, até 08:00).
 */
export function CampoHora({ rotulo, valor, aoMudar, min, max, passo = 5, obrigatorio, ajuda, placeholder = '--:--' }: {
  rotulo: string;
  valor: string;
  aoMudar: (hhmm: string) => void;
  min?: string;
  max?: string;
  passo?: number;
  obrigatorio?: boolean;
  ajuda?: React.ReactNode;
  placeholder?: string;
}) {
  const id = useId();
  const morph = useMorph(340);
  const [texto, setTexto] = useState('');
  const colunas = useRef<HTMLDivElement>(null);
  const atual = valor ? minutos(valor) : null;
  const hora = atual !== null ? Math.floor(atual / 60) : null;
  const fora = (m: number) => (!!min && m < minutos(min)) || (!!max && m > minutos(max));
  const horaMax = max ? Math.floor(minutos(max) / 60) : 23;
  const horaMin = min ? Math.floor(minutos(min) / 60) : 0;

  useEffect(() => {
    if (!morph.aberto) return;
    colunas.current?.querySelectorAll<HTMLElement>('[aria-selected="true"]').forEach((el) => el.scrollIntoView?.({ block: 'center' }));
  }, [morph.aberto]);

  function definir(m: number, fechar: boolean) {
    if (fora(m)) return;
    aoMudar(hhmm(m));
    if (fechar) morph.fechar();
  }

  const gatilho = (
    <>
      <span className="seletor-icone"><IconeRelogio /></span>
      <span className={`seletor-valor mono-num${valor ? '' : ' sem-valor'}`}>{valor || placeholder}</span>
      <SetaMorph />
    </>
  );

  return (
    <div className={`seletor campo-hora${morph.aberto ? ' aberto' : ''}`} ref={morph.raiz}
      onKeyDown={(e) => { if (e.key === 'Escape' && morph.aberto) { e.preventDefault(); morph.fechar(); } }}>
      <span className="seletor-rotulo" id={`${id}-rotulo`}>{rotulo}</span>
      <div className="morph-ancora">
        <button ref={morph.gatilho} type="button" className="seletor-botao" aria-haspopup="dialog" aria-expanded={morph.aberto}
          aria-labelledby={`${id}-rotulo ${id}-valor`} onClick={() => { if (morph.aberto) morph.fechar(); else { setTexto(valor); morph.abrir(); } }}>
          <span className="sr-only" id={`${id}-valor`}>{valor || 'nenhum horário'}</span>
          <span className="seletor-conteudo" aria-hidden="true">{gatilho}</span>
        </button>
        <PainelMorph morph={morph} cabecalho={<button type="button" className="seletor-botao morph-topo" tabIndex={-1} aria-hidden="true" onClick={() => morph.fechar()}>{gatilho}</button>}>
          <div className="hora-campo" role="dialog" aria-label={`Escolher ${rotulo.toLowerCase()}`}>
            <input className="digitar-data" value={texto} placeholder="Digite: 8h30" aria-label="Digitar o horário" autoFocus
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const h = lerHora(texto); if (h) definir(minutos(h), true); } }} />
            <div className="hora-colunas" ref={colunas}>
              <div className="hora-coluna" role="listbox" aria-label="Hora">
                <span className="hora-titulo">Hora</span>
                {Array.from({ length: horaMax - horaMin + 1 }, (_, i) => horaMin + i).map((h) => (
                  <button key={h} type="button" role="option" aria-selected={h === hora} className="hora-opcao"
                    onClick={() => definir(Math.min(h * 60 + (atual !== null ? atual % 60 : 0), max ? minutos(max) : 1439), false)}>{String(h).padStart(2, '0')}</button>
                ))}
              </div>
              <div className="hora-coluna" role="listbox" aria-label="Minuto">
                <span className="hora-titulo">Min</span>
                {Array.from({ length: 60 / passo }, (_, i) => i * passo).map((mi) => {
                  const m = (hora ?? horaMin) * 60 + mi;
                  return (
                    <button key={mi} type="button" role="option" aria-selected={atual !== null && atual % 60 === mi} className="hora-opcao" disabled={fora(m)}
                      onClick={() => definir(m, true)}>{String(mi).padStart(2, '0')}</button>
                  );
                })}
              </div>
            </div>
            {!obrigatorio && valor && <div className="calendario-rodape"><button type="button" className="botao fantasma pequeno" onClick={() => { aoMudar(''); morph.fechar(); }}>Limpar</button></div>}
          </div>
        </PainelMorph>
      </div>
      {ajuda && <span className="ajuda">{ajuda}</span>}
    </div>
  );
}
