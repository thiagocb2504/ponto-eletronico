import { useEffect, useState } from 'react';
import { ultimoFuso } from '../nucleo/sessao';

/** Hora, minuto, segundo e data por extenso no fuso dado (o da empresa, quando conhecido). */
export function partesDaHora(agora: Date, fuso: string) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('pt-BR', {
      timeZone: fuso, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
      weekday: 'long', day: 'numeric', month: 'long',
    }).formatToParts(agora).map((p) => [p.type, p.value]),
  );
  return {
    hora: Number(partes.hour), minuto: Number(partes.minute), segundo: Number(partes.second),
    hh: partes.hour!, mm: partes.minute!, ss: partes.second!,
    data: `${partes.weekday!.charAt(0).toUpperCase()}${partes.weekday!.slice(1)}, ${partes.day} de ${partes.month}`,
  };
}

function useAgora(): Date {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    // Alinha a troca com a virada do segundo, para o ponteiro e os dígitos andarem juntos.
    let t = window.setTimeout(function tique() {
      setAgora(new Date());
      t = window.setTimeout(tique, 1000 - (Date.now() % 1000));
    }, 1000 - (Date.now() % 1000));
    return () => window.clearTimeout(t);
  }, []);
  return agora;
}

/** Hora grande no topo, bem embaixo da webcam: quem bate o ponto vê a hora que vai registrar. */
export function RelogioDigital() {
  const p = partesDaHora(useAgora(), ultimoFuso());
  return (
    <div className="relogio-digital" role="timer" aria-label={`${p.hh}:${p.mm}, ${p.data}`}>
      <span className="relogio-hora" aria-hidden="true">{p.hh}<span className="relogio-pisca">:</span>{p.mm}<small>{p.ss}</small></span>
      <span className="relogio-data" aria-hidden="true">{p.data}</span>
    </div>
  );
}

const TRACOS = Array.from({ length: 60 }, (_, i) => i);

/**
 * Mostrador de relógio enorme e discreto atrás do cartão de login, com a hora certa. Decorativo (aria-hidden).
 * O ponteiro de segundos usa um ângulo que só cresce (não volta de 354° para 0°), para não girar ao contrário.
 */
export function MostradorRelogio() {
  const agora = useAgora();
  const p = partesDaHora(agora, ultimoFuso());
  const [base] = useState(() => Math.floor(Date.now() / 1000) - p.segundo);
  const segundos = Math.floor(agora.getTime() / 1000) - base;
  return (
    <svg className="mostrador" viewBox="-100 -100 200 200" aria-hidden="true" focusable="false">
      <circle r="97" className="mostrador-aro" />
      <circle r="78" className="mostrador-aro fino" />
      {TRACOS.map((i) => (
        <line key={i} y1={i % 5 === 0 ? -94 : -92} y2={-88} className={i % 5 === 0 ? 'traco forte' : 'traco'} transform={`rotate(${i * 6})`} />
      ))}
      <line y2={-46} className="ponteiro hora" style={{ transform: `rotate(${(p.hora % 12) * 30 + p.minuto / 2}deg)` }} />
      <line y2={-66} className="ponteiro minuto" style={{ transform: `rotate(${p.minuto * 6 + p.segundo / 10}deg)` }} />
      <line y1={12} y2={-84} className="ponteiro segundo" style={{ transform: `rotate(${segundos * 6}deg)` }} />
      <circle r="2.4" className="mostrador-centro" />
    </svg>
  );
}
