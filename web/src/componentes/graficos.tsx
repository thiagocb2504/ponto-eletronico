import { OCORRENCIAS, ROTULO_REGISTRO, diaCurto, horas, saldo } from '../nucleo/formato';
import { janelaDoDia, ResumoDoDia } from '../nucleo/dia';
import { JornadaDia } from '../nucleo/tipos';
import { Dica } from './Dica';

const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/**
 * Linha do tempo do dia: barra segmentada (trabalho = verde, intervalo = violeta, cores validadas para
 * daltonismo), com 2 px de folga entre os segmentos. Na versão completa, cada marcação vira um marcador com
 * o horário; na mini (lista de dias), só a barra. A descrição acessível narra o dia inteiro.
 */
export function LinhaDoTempo({ dia, completa = false }: { dia: ResumoDoDia; completa?: boolean }) {
  const [inicio, fim] = janelaDoDia(dia.marcas.map((m) => m.minuto));
  const pos = (min: number) => `${((min - inicio) / (fim - inicio)) * 100}%`;
  const largura = (a: number, b: number) => `${((b - a) / (fim - inicio)) * 100}%`;
  const passo = fim - inicio > 14 * 60 ? 180 : 120;
  const horasEixo: number[] = [];
  for (let h = Math.ceil(inicio / passo) * passo; h <= fim; h += passo) horasEixo.push(h);

  const descricao = dia.segmentos.length === 0
    ? 'Nenhuma marcação neste dia.'
    : dia.segmentos.map((s) => `${s.tipo === 'trabalho' ? 'Trabalho' : 'Intervalo'} das ${hhmm(s.inicio)} às ${s.emAndamento ? 'agora' : hhmm(s.fim)}`).join('; ') + '.';

  return (
    <div className={`tempo${completa ? ' completa' : ''}`} role="img" aria-label={descricao}>
      <div className="tempo-trilha">
        {dia.segmentos.map((s, i) => (
          <Dica key={i} conteudo={`${s.tipo === 'trabalho' ? 'Trabalho' : 'Intervalo'} · ${horas(s.fim - s.inicio)}`}
            detalhe={`${hhmm(s.inicio)} às ${s.emAndamento ? 'agora (em andamento)' : hhmm(s.fim)}`}>
            <span className={`tempo-seg ${s.tipo}${s.emAndamento ? ' andamento' : ''}`} style={{ left: pos(s.inicio), width: largura(s.inicio, s.fim) }} />
          </Dica>
        ))}
      </div>
      {completa && (
        <>
          <div className="tempo-marcas">
            {comRotulo(dia.marcas.map((m) => m.minuto), (fim - inicio) * 0.11).map((mostrar, i) => {
              const m = dia.marcas[i]!;
              return (
                <Dica key={m.id} conteudo={`${ROTULO_REGISTRO[m.tipo]} às ${hhmm(m.minuto)}`}
                  detalhe={m.pendente ? 'Guardada neste navegador, aguardando envio' : m.desconsiderada ? 'Desconsiderada por ajuste' : m.origemRh ? 'Incluída por ajuste do RH' : undefined}>
                  <span className={`tempo-marca${m.pendente ? ' pendente' : ''}${m.desconsiderada ? ' riscada' : ''}`} style={{ left: pos(m.minuto) }}>
                    <i />
                    {mostrar && <b>{hhmm(m.minuto)}</b>}
                  </span>
                </Dica>
              );
            })}
          </div>
          <div className="tempo-eixo" aria-hidden="true">
            {horasEixo.map((h) => <span key={h} style={{ left: pos(h) }}>{String(h / 60).padStart(2, '0')}h</span>)}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Rótulos que colidiriam não são empilhados (skill dataviz): mostra o primeiro e pula os vizinhos
 * mais próximos que `distancia` minutos. O horário continua na dica e na lista de marcações.
 */
export function comRotulo(minutos: number[], distancia: number): boolean[] {
  let ultimo = -Infinity;
  return minutos.map((m, i) => {
    const ehUltimo = i === minutos.length - 1;
    if (m - ultimo >= distancia || (ehUltimo && m - ultimo >= distancia * 0.6)) {
      ultimo = m;
      return true;
    }
    return false;
  });
}

export function LegendaDia() {
  return (
    <div className="legenda">
      <span><i className="leg-trabalho" />Trabalho</span>
      <span><i className="leg-intervalo" />Intervalo</span>
    </div>
  );
}

/** Anel de progresso das horas do dia (medidor): trilha num tom claro do mesmo verde. */
export function AnelProgresso({ valorMin, totalMin, tamanho = 132 }: { valorMin: number; totalMin: number; tamanho?: number }) {
  const r = (tamanho - 16) / 2;
  const c = 2 * Math.PI * r;
  const fracao = Math.min(1, totalMin ? valorMin / totalMin : 0);
  return (
    <svg className="anel" width={tamanho} height={tamanho} viewBox={`0 0 ${tamanho} ${tamanho}`} role="img"
      aria-label={`${horas(valorMin)} trabalhadas de ${horas(totalMin)}`}>
      <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" stroke="var(--anel-trilha)" strokeWidth="12" />
      <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" stroke="var(--serie-trabalho)" strokeWidth="12" strokeLinecap="round"
        strokeDasharray={`${c * fracao} ${c}`} transform={`rotate(-90 ${tamanho / 2} ${tamanho / 2})`} />
      <text x="50%" y="47%" textAnchor="middle" fontSize="24" fontWeight="750" fill="var(--texto)">{horas(valorMin)}</text>
      <text x="50%" y="64%" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--texto-2)">de {horas(totalMin)}</text>
    </svg>
  );
}

type ClasseDia = 'positivo' | 'negativo' | 'zero' | 'falta' | 'folga' | 'futuro';

export function classeDoDia(d: JornadaDia | undefined, data: string, hoje: string): ClasseDia {
  if (data > hoje || !d) return 'futuro';
  if (d.ocorrencias.includes('FALTA')) return 'falta';
  if (d.previstoMin === 0 && d.trabalhadoMin === 0 && !d.parcial) return 'folga';
  if (!d.parcial && d.saldoMin > 0) return 'positivo';
  if (!d.parcial && d.saldoMin < 0) return 'negativo';
  return 'zero';
}

const SEMANA = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

/**
 * Calendário do mês colorido pelo saldo (escala divergente validada: verde = positivo, magenta = negativo,
 * neutro = dentro da jornada). Cada célula também traz o saldo em texto: a cor nunca é a única pista.
 */
export function CalendarioMes({ anoMes, dias, hoje, selecionado, aoSelecionar }: {
  anoMes: string; dias: JornadaDia[]; hoje: string; selecionado?: string; aoSelecionar: (data: string) => void;
}) {
  const [ano, mes] = anoMes.split('-').map(Number);
  const total = new Date(Date.UTC(ano!, mes!, 0)).getUTCDate();
  const primeiroSemana = (new Date(Date.UTC(ano!, mes! - 1, 1)).getUTCDay() + 6) % 7;
  const porData = new Map(dias.map((d) => [d.data, d]));
  const celulas: (string | null)[] = [...Array(primeiroSemana).fill(null)];
  for (let d = 1; d <= total; d++) celulas.push(`${anoMes}-${String(d).padStart(2, '0')}`);

  return (
    <div className="calendario" role="grid" aria-label="Calendário do mês">
      {SEMANA.map((s) => <div key={s} className="semana" role="columnheader">{s}</div>)}
      {celulas.map((data, i) => {
        if (!data) return <div key={`v${i}`} className="dia-cal vazio" aria-hidden="true" />;
        const d = porData.get(data);
        const classe = classeDoDia(d, data, hoje);
        const texto = classe === 'falta' ? 'Falta' : classe === 'folga' || classe === 'futuro' ? '' : d?.parcial ? 'hoje' : saldo(d?.saldoMin ?? 0);
        const clicavel = classe !== 'futuro' && classe !== 'folga';
        const botao = (
          <button key={data} type="button" role="gridcell" disabled={!clicavel}
            className={`dia-cal ${classe}${data === hoje ? ' hoje' : ''}${data === selecionado ? ' selecionado' : ''}`}
            onClick={() => aoSelecionar(data)}
            aria-label={`${diaCurto(data)}: ${classe === 'falta' ? 'falta' : classe === 'folga' ? 'sem jornada' : classe === 'futuro' ? 'ainda não chegou' : `saldo ${saldo(d?.saldoMin ?? 0)}`}`}>
            <span className="n">{Number(data.slice(8))}</span>
            <span className="v">{texto}</span>
          </button>
        );
        if (!clicavel || !d) return botao;
        const resumo = d.parcial ? `Em andamento · ${horas(d.trabalhadoMin)} até agora`
          : classe === 'falta' ? 'Falta: dia de trabalho sem marcação'
            : `Trabalhado ${horas(d.trabalhadoMin)} · saldo ${saldo(d.saldoMin)}`;
        const ocorrencias = d.ocorrencias.filter((o) => o !== 'FALTA').map((o) => OCORRENCIAS[o].rotulo).join(' · ');
        return <Dica key={data} conteudo={diaCurto(data)} detalhe={ocorrencias ? `${resumo} · ${ocorrencias}` : resumo}>{botao}</Dica>;
      })}
    </div>
  );
}

export function LegendaCalendario() {
  return (
    <div className="legenda">
      <span><i className="cal-pos" />Saldo positivo</span>
      <span><i className="cal-zero" />Dentro da jornada</span>
      <span><i className="cal-neg" />Saldo negativo</span>
      <span><i className="cal-falta" />Falta</span>
    </div>
  );
}
