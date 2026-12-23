import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { api } from '../nucleo/api';
import { MarcaDoDia, janelaDoDia, minutoNoFuso, resumirDia } from '../nucleo/dia';
import { Link } from 'react-router';
import {
  OCORRENCIAS, ROTULO_REGISTRO, ROTULO_TIPO_DIA, diaNoFuso, hoje, hora, horas, mensagemDeErro, nomeDoMes, saldo,
} from '../nucleo/formato';
import { useFuso } from '../nucleo/sessao';
import { JornadaDia, Registro, ResumoPeriodo } from '../nucleo/tipos';
import { Kpi, Mensagem, Vazio } from './comuns';
import { BarraSaldo, CalendarioMes, EixoHoras, LegendaCalendario, LegendaDia, LinhaDoTempo, MedidorDia, classeDoDia } from './graficos';
import { IconeCalendario, IconeDownload, IconeEsquerda, IconeDireita, IconeMais, IconeRecibo } from './icones';
import { Dica } from './Dica';

interface Props {
  /** Sem colaboradorId, mostra o espelho de quem está logado. */
  colaboradorId?: string;
  permiteAjuste?: boolean;
  versao?: number;
  aoDesconsiderar?: (r: Registro) => void;
  aoIncluir?: (data: string) => void;
}

const mesAnterior = (m: string) => { const [a, n] = m.split('-').map(Number); return n === 1 ? `${a! - 1}-12` : `${a}-${String(n! - 1).padStart(2, '0')}`; };
const mesSeguinte = (m: string) => { const [a, n] = m.split('-').map(Number); return n === 12 ? `${a! + 1}-01` : `${a}-${String(n! + 1).padStart(2, '0')}`; };
const ultimoDia = (m: string) => { const [a, n] = m.split('-').map(Number); return `${m}-${String(new Date(Date.UTC(a!, n!, 0)).getUTCDate()).padStart(2, '0')}`; };
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.round(min) % 60).padStart(2, '0')}`;
const media = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);

/**
 * Espelho de ponto do mês (RF04, RF09): indicadores, calendário colorido pelo saldo, médias e o dia a dia
 * com a linha do tempo de cada dia. Usado pelo colaborador (Meu ponto) e pelo RH (página do colaborador).
 */
export function Espelho({ colaboradorId, permiteAjuste = false, versao = 0, aoDesconsiderar, aoIncluir }: Props) {
  const fuso = useFuso();
  const hojeData = hoje(fuso);
  const [mes, setMes] = useState(hojeData.slice(0, 7));
  const [selecionado, setSelecionado] = useState<string>();
  const de = `${mes}-01`;
  const ate = ultimoDia(mes) < hojeData ? ultimoDia(mes) : hojeData;
  const futuro = de > hojeData;

  const consulta = useQuery({
    queryKey: ['espelho', colaboradorId ?? 'eu', de, ate, versao],
    enabled: !futuro,
    queryFn: async () => {
      const [resumo, registros] = await Promise.all(colaboradorId
        ? [api.jornadaDe(colaboradorId, de, ate), api.registrosDe(colaboradorId, de, ate)]
        : [api.minhaJornada(de, ate), api.meusRegistros(de, ate)]);
      return { resumo, registros };
    },
  });

  const dados = useMemo(() => {
    if (!consulta.data) return null;
    const { resumo, registros } = consulta.data;
    const porDia = new Map<string, Registro[]>();
    for (const r of registros) {
      const d = diaNoFuso(r.momento, fuso);
      porDia.set(d, [...(porDia.get(d) ?? []), r]);
    }
    const agora = new Date();
    const linhas = resumo.dias.map((d) => {
      const regs = porDia.get(d.data) ?? [];
      const marcas: MarcaDoDia[] = regs.map((r) => ({ id: r.id, tipo: r.tipo, momento: r.momento, desconsiderada: r.desconsiderado, origemRh: r.origem === 'RH' }));
      return { jornada: d, registros: regs, dia: resumirDia(marcas, fuso, d.data === hojeData ? agora : null) };
    });
    const comTrabalho = linhas.filter((l) => l.jornada.trabalhadoMin > 0 && !l.jornada.parcial);
    // Uma janela só para o mês inteiro: as linhas do "Dia a dia" ficam no mesmo eixo e se comparam a olho.
    const janela = janelaDoDia(linhas.flatMap((l) => l.dia.marcas.map((m) => m.minuto)), 7 * 60, 19 * 60);
    const entradas = linhas.map((l) => l.registros.find((r) => r.tipo === 'ENTRADA' && !r.desconsiderado)).filter(Boolean).map((r) => minutoNoFuso(r!.momento, fuso));
    const saidas = linhas.map((l) => [...l.registros].reverse().find((r) => r.tipo === 'SAIDA' && !r.desconsiderado)).filter(Boolean).map((r) => minutoNoFuso(r!.momento, fuso));
    return {
      resumo, linhas, janela,
      medias: {
        entrada: media(entradas), saida: media(saidas),
        intervalo: media(comTrabalho.map((l) => l.dia.intervaloMin).filter((v) => v > 0)),
        jornada: media(comTrabalho.map((l) => l.jornada.trabalhadoMin)),
      },
      diasTrabalhados: linhas.filter((l) => l.jornada.trabalhadoMin > 0).length,
      diasPrevistos: linhas.filter((l) => l.jornada.previstoMin > 0 || l.jornada.parcial).length,
    };
  }, [consulta.data, fuso, hojeData]);

  function selecionar(data: string) {
    setSelecionado(data);
    document.getElementById(`dia-${data}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  const r = dados?.resumo;
  const visiveis = (dados?.linhas ?? []).filter((l) => l.jornada.previstoMin > 0 || l.registros.length > 0 || l.jornada.ocorrencias.length > 0
    || l.jornada.parcial || ['FERIADO', 'FERIAS', 'ATESTADO', 'ABONO', 'LICENCA'].includes(l.jornada.tipoDia)).reverse();

  return (
    <div className="empilhar espelho">
      <div className="barra-ferramentas">
        <div className="mes-nav">
          <Dica conteudo="Mês anterior" rotulo><button type="button" className="botao-icone" aria-label="Mês anterior" onClick={() => setMes(mesAnterior(mes))}><IconeEsquerda /></button></Dica>
          <strong>{nomeDoMes(mes)} {mes.slice(0, 4)}</strong>
          <Dica conteudo="Próximo mês" rotulo desativada={mesSeguinte(mes) > hojeData.slice(0, 7)}><button type="button" className="botao-icone" aria-label="Próximo mês" disabled={mesSeguinte(mes) > hojeData.slice(0, 7)} onClick={() => setMes(mesSeguinte(mes))}><IconeDireita /></button></Dica>
          {mes !== hojeData.slice(0, 7) && <button type="button" className="botao fantasma pequeno" onClick={() => setMes(hojeData.slice(0, 7))}>Mês atual</button>}
        </div>
        {r && (
          <Dica conteudo="Baixar o mês em planilha" detalhe="Arquivo CSV com marcações, horas, saldo e ocorrências. Abre no Excel.">
            <button type="button" className="botao pequeno" onClick={() => exportarCsv(r, dados!.linhas, fuso)}><IconeDownload />Exportar CSV</button>
          </Dica>
        )}
      </div>

      {consulta.error && <Mensagem tipo="erro">{mensagemDeErro(consulta.error)}</Mensagem>}

      {r && dados && (
        <>
          <div className="kpis">
            <Kpi rotulo="Saldo do mês" valor={saldo(r.saldoMin)}
              explicacao={{ conteudo: 'Trabalhado menos previsto no mês', detalhe: 'Diferenças de até 10 min no dia não contam (CLT art. 58). Acima disso, conta o tempo todo.' }}
              delta={{ texto: r.saldoMin > 0 ? 'a favor' : r.saldoMin < 0 ? 'a compensar' : 'em dia', tipo: r.saldoMin > 0 ? 'positivo' : r.saldoMin < 0 ? 'negativo' : 'neutro' }}
              detalhe="Dias em andamento entram quando fecham" />
            <Kpi rotulo="Horas trabalhadas" valor={horas(r.trabalhadoMin)}
              explicacao={{ conteudo: 'A barra mostra o trabalhado sobre o previsto até hoje', detalhe: 'O previsto de cada dia vem da escala vigente nele. O intervalo nunca é descontado automaticamente.' }} medidor={r.previstoMin ? r.trabalhadoMin / r.previstoMin : 0}
              detalhe={`de ${horas(r.previstoMin)} previstas até hoje`} />
            <Kpi rotulo="Dias trabalhados" valor={`${dados.diasTrabalhados}/${dados.diasPrevistos}`} detalhe={`${r.dias.filter((d) => d.tipoDia !== 'FOLGA' && d.tipoDia !== 'FORA_DO_CONTRATO').length} dias de trabalho na escala em ${nomeDoMes(mes).toLowerCase()}`} />
            <Kpi rotulo="Atrasos e faltas" valor={`${r.atrasos} · ${r.faltas}`} detalhe="atrasos · faltas" />
            <Kpi rotulo="Dias a corrigir" valor={r.diasComInconsistencia}
              explicacao={{ conteudo: 'Dias com marcação faltando ou fora de ordem', detalhe: 'Ex.: entrada sem saída. Peça um ajuste para o mês poder ser fechado.' }}
              delta={r.diasComInconsistencia ? { texto: 'pedir ajuste', tipo: 'negativo' } : { texto: 'tudo certo', tipo: 'positivo' }}
              detalhe="marcações incompletas" />
          </div>

          <div className="grade-espelho">
            <section className="cartao" aria-labelledby="titulo-cal">
              <div className="cartao-cabecalho"><div><h2 id="titulo-cal">Calendário do mês</h2><p>Toque num dia para ver os detalhes.</p></div><LegendaCalendario /></div>
              <div className="cartao-corpo">
                <CalendarioMes anoMes={mes} dias={r.dias} hoje={hojeData} selecionado={selecionado} aoSelecionar={selecionar} />
              </div>
            </section>
            <section className="cartao" aria-labelledby="titulo-medias">
              <div className="cartao-cabecalho"><div><h2 id="titulo-medias">Ritmo do mês</h2><p>Médias dos dias com marcação.</p></div></div>
              <div className="cartao-corpo medias">
                <div><span>Entrada média</span><strong>{dados.medias.entrada !== null ? hhmm(dados.medias.entrada) : '—'}</strong></div>
                <div><span>Saída média</span><strong>{dados.medias.saida !== null ? hhmm(dados.medias.saida) : '—'}</strong></div>
                <div><span>Intervalo médio</span><strong>{dados.medias.intervalo !== null ? horas(Math.round(dados.medias.intervalo)) : '—'}</strong></div>
                <div><span>Jornada média</span><strong>{dados.medias.jornada !== null ? horas(Math.round(dados.medias.jornada)) : '—'}</strong></div>
                <p className="nota">O previsto segue a escala de cada dia; trocas de escala não mudam os meses anteriores.</p>
              </div>
            </section>
          </div>

          <section className="cartao" aria-labelledby="titulo-dias">
            <div className="cartao-cabecalho"><div><h2 id="titulo-dias">Dia a dia</h2><p>Do mais recente para o mais antigo. Horários no fuso da empresa.</p></div><LegendaDia /></div>
            <div className="dias espaco-cima" role="table" aria-label="Espelho de ponto">
              <div className="dia cabecalho" role="row">
                <span role="columnheader">Dia</span><span role="columnheader" className="col-eixo"><span className="sr-only">Marcações</span><EixoHoras janela={dados.janela} /></span>
                <span role="columnheader" className="texto-direita col-trabalhado">Trabalhado</span><span role="columnheader" className="texto-direita col-saldo">Saldo</span>
                <span role="columnheader">Ocorrências</span><span role="columnheader" />
              </div>
              {visiveis.map(({ jornada: d, registros, dia }) => (
                <LinhaDia key={d.data} d={d} registros={registros} dia={dia} fuso={fuso} destacado={d.data === selecionado}
                  permiteAjuste={permiteAjuste} aoDesconsiderar={aoDesconsiderar} aoIncluir={aoIncluir} classe={classeDoDia(d, d.data, hojeData)}
                  comprovanteDaEquipe={!!colaboradorId} janela={dados.janela} hoje={d.data === hojeData} />
              ))}
              {visiveis.length === 0 && <Vazio icone={<IconeCalendario />}>Nenhuma marcação neste mês.</Vazio>}
            </div>
          </section>
        </>
      )}
      {(consulta.isLoading || futuro) && !r && (futuro ? <Vazio icone={<IconeCalendario />}>Esse mês ainda não começou.</Vazio> : <div className="esqueleto esqueleto-espelho" />)}
    </div>
  );
}

function LinhaDia({ d, registros, dia, fuso, destacado, permiteAjuste, aoDesconsiderar, aoIncluir, classe, comprovanteDaEquipe, janela, hoje: ehHoje }: {
  d: JornadaDia; registros: Registro[]; dia: ReturnType<typeof resumirDia>; fuso: string; destacado: boolean; permiteAjuste: boolean;
  aoDesconsiderar?: (r: Registro) => void; aoIncluir?: (data: string) => void; classe: string; comprovanteDaEquipe: boolean;
  janela: [number, number]; hoje: boolean;
}) {
  const [ano, mes, n] = d.data.split('-').map(Number);
  const semana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(ano!, mes! - 1, n!))).replace('.', '');
  const ordenados = [...registros].sort((a, b) => a.momento.localeCompare(b.momento));
  const saldoTipo = d.parcial ? 'neutro' : d.saldoMin > 0 ? 'positivo' : d.saldoMin < 0 ? 'negativo' : 'neutro';
  return (
    <div id={`dia-${d.data}`} role="row" className={`dia${destacado ? ' destacado' : ''}${classe === 'folga' ? ' sem-jornada' : ''}${classe === 'feriado' || classe === 'ausencia' ? ` dia-especial ${classe}` : ''}`}>
      <div className="data" role="cell"><strong>{String(n).padStart(2, '0')}</strong><span>{semana}</span>{ehHoje && <em>hoje</em>}</div>
      <div className="barra" role="cell">
        <LinhaDoTempo dia={dia} janela={janela} />
        <div className="marcas">
          {ordenados.map((r) => {
            const intervalo = r.tipo === 'ALMOCO_INICIO' || r.tipo === 'ALMOCO_FIM';
            const cls = `marca-chip${intervalo ? ' intervalo' : ''}${r.origem === 'RH' ? ' rh' : ''}${r.desconsiderado ? ' riscado' : ''}${r.foraDaArea ? ' fora' : ''}`;
            const local = r.origem !== 'CELULAR' ? '' : r.foraDaArea
              ? (r.distanciaM !== undefined && r.distanciaM >= 0 ? ` · celular, fora da área (${r.distanciaM >= 1000 ? `${(r.distanciaM / 1000).toFixed(1).replace('.', ',')} km` : `${r.distanciaM} m`})` : ' · celular, sem localização')
              : ' · celular, dentro da área';
            const titulo = `${ROTULO_REGISTRO[r.tipo]}${r.desconsiderado ? ' (desconsiderada)' : r.origem === 'RH' ? ' (incluída por ajuste)' : ''}${local}`;
            return permiteAjuste && !r.desconsiderado
              ? <Dica key={r.id} conteudo={titulo} detalhe="Clique para pedir que seja desconsiderada"><button type="button" className={cls} onClick={() => aoDesconsiderar?.(r)}><i />{hora(r.momento, fuso)}</button></Dica>
              : <Dica key={r.id} conteudo={titulo}><span className={cls}><i />{hora(r.momento, fuso)}</span></Dica>;
          })}
          {ordenados.length === 0 && <span className="suave">{classe === 'falta' ? 'Sem marcações' : classe === 'feriado' || classe === 'ausencia' ? '' : '—'}</span>}
          {ordenados.some((r) => r.nsr) && (
            <Dica conteudo="Comprovantes das marcações" detalhe="Cada marcação tem um comprovante com número sequencial (NSR), para imprimir ou salvar em PDF.">
              <span className="comprovantes-dia">
                {ordenados.filter((r) => r.nsr).map((r) => (
                  <Link key={r.id} to={`/comprovante/${r.id}${comprovanteDaEquipe ? '?equipe=1' : ''}`} className="link-comprovante" aria-label={`Comprovante da ${ROTULO_REGISTRO[r.tipo].toLowerCase()} das ${hora(r.momento, fuso)}`}>
                    <IconeRecibo />
                  </Link>
                ))}
              </span>
            </Dica>
          )}
        </div>
      </div>
      <div className="valor col-trabalhado" role="cell">
        {d.trabalhadoMin ? horas(d.trabalhadoMin) : '—'}
        {(d.trabalhadoMin > 0 || d.previstoMin > 0) && <MedidorDia trabalhadoMin={d.trabalhadoMin} previstoMin={d.previstoMin} />}
        <small>{d.intervaloMin ? `intervalo ${horas(d.intervaloMin)}` : ''}</small>
      </div>
      <div className="valor col-saldo" role="cell">
        {d.parcial ? <span className="delta neutro">em andamento</span> : d.previstoMin || d.saldoMin ? (
          <><span className={`delta ${saldoTipo}`}>{saldo(d.saldoMin)}</span><BarraSaldo saldoMin={d.saldoMin} /></>
        ) : <span className="suave">—</span>}
      </div>
      <div className="ocorrencias selos" role="cell">
        {d.tipoDia !== 'TRABALHO' && d.tipoDia !== 'FOLGA' && d.tipoDia !== 'FORA_DO_CONTRATO' && (
          <span className={`selo dia-${d.tipoDia.toLowerCase()}`}>{d.descricaoDia ?? ROTULO_TIPO_DIA[d.tipoDia]}</span>
        )}
        {d.ocorrencias.map((o) => (
          <span key={o} className={`selo ${OCORRENCIAS[o].inconsistencia ? 'perigo' : 'alerta'}`}>{OCORRENCIAS[o].rotulo}{o === 'ATRASO' ? ` ${d.atrasoMin < 60 ? `${d.atrasoMin} min` : horas(d.atrasoMin)}` : ''}</span>
        ))}
      </div>
      <div className="acoes-dia" role="cell">
        {permiteAjuste && (
          <Dica conteudo="Esqueceu de marcar?" detalhe="Peça ao RH para incluir uma marcação neste dia" lado="esquerda">
            <button type="button" className="botao fantasma pequeno" onClick={() => aoIncluir?.(d.data)}><IconeMais />Incluir</button>
          </Dica>
        )}
      </div>
    </div>
  );
}

function exportarCsv(resumo: ResumoPeriodo, linhas: { jornada: JornadaDia; registros: Registro[] }[], fuso: string): void {
  const csv = [['data', 'marcacoes', 'trabalhado', 'intervalo', 'previsto', 'saldo', 'ocorrencias']];
  for (const { jornada: d, registros } of linhas) {
    const marcas = registros.map((r) => `${ROTULO_REGISTRO[r.tipo]} ${hora(r.momento, fuso)}${r.desconsiderado ? ' (desconsiderada)' : ''}`).join(' | ');
    csv.push([d.data, marcas, horas(d.trabalhadoMin), horas(d.intervaloMin), horas(d.previstoMin), d.parcial ? '' : saldo(d.saldoMin),
      d.ocorrencias.map((o) => OCORRENCIAS[o].rotulo).join(' | ')]);
  }
  csv.push(['total', '', horas(resumo.trabalhadoMin), '', horas(resumo.previstoMin), saldo(resumo.saldoMin), '']);
  const texto = csv.map((l) => l.map((c) => `"${c.replaceAll('"', '""')}"`).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + texto], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `espelho-${resumo.inicio}-a-${resumo.fim}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
