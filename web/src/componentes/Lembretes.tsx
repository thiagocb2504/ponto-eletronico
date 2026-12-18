import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../nucleo/api';
import { minutoNoFuso } from '../nucleo/dia';
import { diaNoFuso, hoje, somarDias } from '../nucleo/formato';
import { Lembrete, lembretes } from '../nucleo/lembretes';
import { useFuso } from '../nucleo/sessao';
import { Registro } from '../nucleo/tipos';
import { IconeAlerta, IconeSino } from './icones';

const CHAVE_AVISOS = 'ponto.avisos';
const suportaAvisos = () => typeof Notification !== 'undefined';

/**
 * Lembretes de ponto esquecido do próprio colaborador. Só sugerem (nunca bloqueiam). Com a permissão do navegador,
 * também avisam quando a aba do ponto está em segundo plano, uma vez por lembrete por dia.
 */
export function Lembretes({ registrosHoje }: { registrosHoje: Pick<Registro, 'tipo' | 'momento' | 'desconsiderado'>[] }) {
  const fuso = useFuso();
  const dia = hoje(fuso);
  const jornada = useQuery({ queryKey: ['jornada-lembretes', dia], queryFn: () => api.minhaJornada(somarDias(dia, -7), dia), refetchInterval: 300_000 });
  const acesso = useQuery({ queryKey: ['meu-acesso'], queryFn: api.meuAcesso });
  const [agora, setAgora] = useState(() => new Date());
  const [avisos, setAvisos] = useState(() => suportaAvisos() && Notification.permission === 'granted' && localStorage.getItem(CHAVE_AVISOS) === '1');

  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const lista = useMemo<Lembrete[]>(() => {
    const dias = jornada.data?.dias ?? [];
    const hojeJ = dias.find((d) => d.data === dia);
    // Último dia de trabalho antes de hoje (pula fim de semana e feriado).
    const anterior = [...dias].reverse().find((d) => d.data < dia && (d.previstoMin > 0 || d.trabalhadoMin > 0));
    const ontemIncompleto = !!anterior && anterior.ocorrencias.some((o) => ['ENTRADA_DUPLICADA', 'MARCACAO_SEM_ENTRADA', 'ALMOCO_SEM_INICIO', 'ALMOCO_SEM_FIM', 'JORNADA_SEM_SAIDA'].includes(o));
    return lembretes({
      hoje: registrosHoje.filter((r) => diaNoFuso(r.momento, fuso) === dia),
      agora,
      minutoAgora: minutoNoFuso(agora.toISOString(), fuso),
      entradaPrevista: acesso.data?.entradaPrevista?.slice(0, 5),
      diaDeTrabalho: hojeJ ? hojeJ.tipoDia === 'TRABALHO' || (hojeJ.tipoDia === 'ABONO' && hojeJ.previstoMin > 0) : true,
      ontemIncompleto,
    });
  }, [jornada.data, registrosHoje, agora, acesso.data, dia, fuso]);

  // Aviso do navegador para lembretes novos, só com a aba em segundo plano.
  useEffect(() => {
    if (!avisos || !suportaAvisos() || Notification.permission !== 'granted') return;
    for (const l of lista) {
      const chave = `ponto.avisado.${dia}.${l.tipo}`;
      if (document.hidden && !sessionStorage.getItem(chave)) {
        sessionStorage.setItem(chave, '1');
        new Notification(l.titulo, { body: l.texto, icon: `${import.meta.env.BASE_URL}logo.png`, tag: chave });
      }
    }
  }, [lista, avisos, dia]);

  async function alternarAvisos() {
    if (avisos) {
      localStorage.removeItem(CHAVE_AVISOS);
      setAvisos(false);
      return;
    }
    const permissao = await Notification.requestPermission();
    if (permissao === 'granted') {
      localStorage.setItem(CHAVE_AVISOS, '1');
      setAvisos(true);
    }
  }

  return (
    <section className={`lembretes${lista.length ? ' com-itens' : ''}`} aria-labelledby="titulo-lembretes" aria-live="polite">
      <div className="linha entre">
        <h2 id="titulo-lembretes" className="linha"><IconeSino />Lembretes</h2>
        {suportaAvisos() && Notification.permission !== 'denied' && (
          <button type="button" className="botao fantasma pequeno" aria-pressed={avisos} onClick={() => void alternarAvisos()}>
            {avisos ? 'Avisos ligados' : 'Avisar no navegador'}
          </button>
        )}
      </div>
      {lista.length ? (
        <ul>
          {lista.map((l) => (
            <li key={l.tipo} className={`lembrete ${l.tipo.toLowerCase()}`}><IconeAlerta /><div><strong>{l.titulo}</strong><span>{l.texto}</span></div></li>
          ))}
        </ul>
      ) : <p className="suave">Tudo em dia por aqui.</p>}
    </section>
  );
}
