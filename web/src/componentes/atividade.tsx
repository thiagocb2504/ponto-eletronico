import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, ReactNode, useState } from 'react';
import { api } from '../nucleo/api';
import { dataBr, diaCurto, diaNoFuso, hoje, horas, hora, inicioDoMes, mensagemDeErro, somarDias } from '../nucleo/formato';
import { JustificativaOciosidade, Ociosidade, ResumoAtividade } from '../nucleo/tipos';
import { Kpi, Mensagem, Vazio } from './comuns';
import { Dica, DicaInfo } from './Dica';
import { IconeAlerta, IconeAtividade, IconeCheck, IconeX } from './icones';
import { Seletor } from './Seletor';

/**
 * Atividade agregada (fase 5). O mesmo componente mostra a atividade para o colaborador (Meu ponto), para o RH e
 * para o gestor (detalhe do colaborador): todos veem exatamente os mesmos números.
 */

export const ROTULO_JUSTIFICATIVA: Record<JustificativaOciosidade, string> = {
  REUNIAO: 'Reunião', CHAMADA: 'Chamada', PAUSA: 'Pausa', OUTRO: 'Outro',
};

export type Periodo = 'semana' | 'mes' | 'anterior';

/** Intervalo de datas (no fuso da empresa) de cada período do filtro. */
export function intervaloDe(periodo: Periodo, fuso: string): { de: string; ate: string; rotulo: string } {
  const h = hoje(fuso);
  if (periodo === 'semana') {
    const diaSemana = (new Date(`${h}T12:00:00Z`).getUTCDay() + 6) % 7; // segunda = 0
    return { de: somarDias(h, -diaSemana), ate: h, rotulo: 'nesta semana' };
  }
  if (periodo === 'mes') return { de: inicioDoMes(h), ate: h, rotulo: 'neste mês' };
  const fimAnterior = somarDias(inicioDoMes(h), -1);
  return { de: inicioDoMes(fimAnterior), ate: fimAnterior, rotulo: 'no mês passado' };
}

export function FiltroPeriodo({ valor, aoMudar }: { valor: Periodo; aoMudar: (p: Periodo) => void }) {
  return (
    <div className="segmentado" role="group" aria-label="Período">
      {([['semana', 'Esta semana'], ['mes', 'Este mês'], ['anterior', 'Mês passado']] as const).map(([v, r]) => (
        <button key={v} type="button" aria-pressed={valor === v} onClick={() => aoMudar(v)}>{r}</button>
      ))}
    </div>
  );
}

export function LegendaAtividade() {
  return (
    <div className="legenda" aria-hidden="true">
      <span><i className="atv-ativo" />Ativo</span>
      <span><i className="atv-ocioso" />Ocioso</span>
    </div>
  );
}

/**
 * Barra empilhada ativo + ocioso. A escala {@code maxMin} é a mesma para todas as linhas da tabela, para comparar.
 * Os números ficam sempre escritos ao lado (cor nunca é a única pista).
 */
export function BarraAtividade({ ativoMin, ociosoMin, maxMin, titulo }: { ativoMin: number; ociosoMin: number; maxMin: number; titulo: string }) {
  const total = ativoMin + ociosoMin;
  const escala = Math.max(maxMin, 1);
  const pct = (m: number) => `${(m / escala) * 100}%`;
  return (
    <Dica conteudo={titulo} detalhe={`Ativo ${horas(ativoMin)} · ocioso ${horas(ociosoMin)}${total ? ` (${Math.round((ociosoMin / total) * 100)}% ocioso)` : ''}`}>
      <div className="barra-atividade" role="img" aria-label={`${titulo}: ativo ${horas(ativoMin)}, ocioso ${horas(ociosoMin)}`} tabIndex={0}>
        {ativoMin > 0 && <span className="atv-ativo" style={{ width: pct(ativoMin) }} />}
        {ociosoMin > 0 && <span className="atv-ocioso" style={{ width: pct(ociosoMin) }} />}
      </div>
    </Dica>
  );
}

/** Situação de um alerta: justificado (com o motivo) ou aguardando a explicação do colaborador. */
export function SeloAlerta({ o }: { o: Ociosidade }) {
  return o.justificativa
    ? <span className="selo sucesso"><IconeCheck />{ROTULO_JUSTIFICATIVA[o.justificativa]}{o.texto ? `: ${o.texto}` : ''}</span>
    : <span className="selo alerta"><IconeAlerta />Sem justificativa</span>;
}

/**
 * Resumo do período: indicadores, barra por dia e alertas acima de 25 min. {@code podeJustificar} só para o próprio
 * colaborador (RF05); RH e gestor veem os mesmos dados, sem a ação.
 */
export function ResumoDaAtividade({ resumo, fuso, de, ate, podeJustificar, vazio }: {
  resumo: ResumoAtividade; fuso: string; de: string; ate: string; podeJustificar?: boolean; vazio?: ReactNode;
}) {
  const [justificando, setJustificando] = useState<Ociosidade | null>(null);
  const maior = Math.max(...resumo.dias.map((d) => d.ativoMin + d.ociosoMin), 60);
  const alertas = resumo.dias.flatMap((d) => d.alertas);
  const total = resumo.ativoMin + resumo.ociosoMin;

  if (!resumo.dias.length) {
    return <Vazio icone={<IconeAtividade />}>{vazio ?? 'Nenhuma medição neste período.'}</Vazio>;
  }
  return (
    <div className="empilhar atividade-resumo">
      <div className="kpis">
        <Kpi rotulo="Ativo" valor={horas(resumo.ativoMin)} detalhe={`${resumo.dias.length} ${resumo.dias.length === 1 ? 'dia medido' : 'dias medidos'}`} />
        <Kpi rotulo="Ocioso" valor={horas(resumo.ociosoMin)} detalhe={total ? `${Math.round((resumo.ociosoMin / total) * 100)}% do tempo medido` : undefined}
          explicacao={{ conteudo: 'Tempo sem uso do computador durante a jornada', detalhe: 'Conta a partir de 1 minuto sem mexer no mouse ou teclado. Não registra o que estava na tela.' }} />
        <Kpi rotulo="Média ociosa por dia" valor={horas(resumo.mediaOciosaDiaMin)} />
        <Kpi rotulo="Alertas acima de 25 min" valor={resumo.alertas}
          detalhe={resumo.alertasPendentes ? `${resumo.alertasPendentes} sem justificativa` : resumo.alertas ? 'Todos justificados' : 'Nenhum no período'} />
      </div>

      <section className="cartao" aria-labelledby="titulo-atv-dias">
        <div className="cartao-cabecalho">
          <div><h2 id="titulo-atv-dias">Dia a dia</h2><p>Só o tempo medido com a jornada aberta. Almoço não entra.</p></div>
          <LegendaAtividade />
        </div>
        <table className="tabela responsiva tres-colunas">
          <thead><tr><th>Dia</th><th className="col-grafico">Ativo e ocioso</th><th className="num">Ativo</th><th className="num">Ocioso</th><th>Alertas</th></tr></thead>
          <tbody>
            {resumo.dias.map((d) => (
              <tr key={d.data}>
                <td className="principal-celula"><strong className="num">{diaCurto(d.data)}</strong></td>
                <td data-rotulo="Ativo e ocioso" className="col-grafico"><BarraAtividade ativoMin={d.ativoMin} ociosoMin={d.ociosoMin} maxMin={maior} titulo={dataBr(d.data)} /></td>
                <td data-rotulo="Ativo" className="num">{horas(d.ativoMin)}</td>
                <td data-rotulo="Ocioso" className="num">{horas(d.ociosoMin)}</td>
                <td data-rotulo="Alertas">{d.alertas.length ? <span className="selo alerta"><IconeAlerta />{d.alertas.length}</span> : <span className="nota">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="cartao" aria-labelledby="titulo-atv-alertas">
        <div className="cartao-cabecalho">
          <div>
            <h2 id="titulo-atv-alertas" className="linha">Ociosidade acima de 25 minutos
              <DicaInfo sobre="Alerta" conteudo="É só um alerta, não uma punição" detalhe="Reunião, chamada ou pausa explicam a ociosidade. O alerta não entra em avaliação." />
            </h2>
            <p>{podeJustificar ? 'Explique o que foi (reunião, chamada, pausa). O RH vê a mesma lista.' : 'A explicação é dada pelo próprio colaborador.'}</p>
          </div>
        </div>
        <div className="cartao-corpo">
          {alertas.length === 0 && <Vazio icone={<IconeCheck />}>Nenhuma ociosidade longa {de === ate ? 'hoje' : 'no período'}.</Vazio>}
          <ul className="lista-alertas">
            {alertas.map((o) => (
              <li key={o.inicio}>
                <div>
                  <strong>{diaCurto(diaNoFuso(o.inicio, fuso))} · {hora(o.inicio, fuso)} às {hora(o.fim, fuso)}</strong>
                  <span className="nota">{horas(o.minutos)} sem uso do computador</span>
                </div>
                <div className="linha envolver">
                  <SeloAlerta o={o} />
                  {podeJustificar && (
                    <button type="button" className="botao pequeno" onClick={() => setJustificando(o)}>{o.justificativa ? 'Mudar' : 'Justificar'}</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
      {justificando && <Justificar ociosidade={justificando} fuso={fuso} de={de} ate={ate} aoFechar={() => setJustificando(null)} />}
    </div>
  );
}

function Justificar({ ociosidade, fuso, de, ate, aoFechar }: { ociosidade: Ociosidade; fuso: string; de: string; ate: string; aoFechar: () => void }) {
  const consultas = useQueryClient();
  const [motivo, setMotivo] = useState<JustificativaOciosidade>(ociosidade.justificativa ?? 'REUNIAO');
  const [texto, setTexto] = useState(ociosidade.texto ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      await api.justificarOciosidade(ociosidade.inicio, ociosidade.fim, motivo, texto.trim(), de, ate);
      await consultas.invalidateQueries({ queryKey: ['minha-atividade'] });
      aoFechar();
    } catch (er) {
      setErro(mensagemDeErro(er));
      setSalvando(false);
    }
  }

  return (
    <div className="sobreposicao" onClick={aoFechar} role="presentation">
      <form className="gaveta" onSubmit={salvar} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="titulo-justificar">
        <div className="gaveta-cabecalho">
          <div>
            <h2 id="titulo-justificar">Justificar ociosidade</h2>
            <p>{hora(ociosidade.inicio, fuso)} às {hora(ociosidade.fim, fuso)} ({horas(ociosidade.minutos)}). O RH e seu gestor veem a justificativa.</p>
          </div>
          <Dica conteudo="Fechar" rotulo lado="esquerda"><button type="button" className="botao-icone" aria-label="Fechar" onClick={aoFechar}><IconeX /></button></Dica>
        </div>
        <Seletor rotulo="O que foi" valor={motivo} aoMudar={setMotivo} opcoes={[
          { valor: 'REUNIAO', rotulo: 'Reunião', detalhe: 'Presencial ou por vídeo, longe do teclado' },
          { valor: 'CHAMADA', rotulo: 'Chamada', detalhe: 'Telefone ou atendimento' },
          { valor: 'PAUSA', rotulo: 'Pausa', detalhe: 'Café, banheiro, descanso' },
          { valor: 'OUTRO', rotulo: 'Outro', detalhe: 'Explique em poucas palavras' },
        ]} />
        <label>Detalhe{motivo === 'OUTRO' ? '' : ' (opcional)'}
          <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={200} required={motivo === 'OUTRO'} placeholder="Ex.: reunião de planejamento" />
          <span className="ajuda">Não escreva dados de clientes nem de saúde.</span>
        </label>
        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
        <div className="gaveta-rodape">
          <button type="button" className="botao fantasma" onClick={aoFechar}>Cancelar</button>
          <button type="submit" className="botao primario" disabled={salvando || (motivo === 'OUTRO' && !texto.trim())}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </div>
  );
}

/**
 * Atividade com filtro de período. Sem {@code colaboradorId}: a própria (Meu ponto, pode justificar). Com ele: a de
 * alguém da equipe (RH ou gestor), com os mesmos números que a pessoa vê.
 */
export function AtividadeDoPeriodo({ colaboradorId, fuso }: { colaboradorId?: string; fuso: string }) {
  const [periodo, setPeriodo] = useState<Periodo>('semana');
  const { de, ate } = intervaloDe(periodo, fuso);
  const consulta = useQuery({
    queryKey: colaboradorId ? ['atividade-de', colaboradorId, de, ate] : ['minha-atividade', de, ate],
    queryFn: () => (colaboradorId ? api.atividadeDe(colaboradorId, de, ate) : api.minhaAtividade(de, ate)),
  });
  return (
    <section className="empilhar" aria-labelledby="titulo-atividade">
      <div className="linha entre envolver">
        <div>
          <h2 id="titulo-atividade">{colaboradorId ? 'Atividade' : 'Minha atividade'}</h2>
          <p className="suave">
            {colaboradorId ? 'Os mesmos números que o colaborador vê em "Meu ponto".'
              : 'Só se você estava usando o computador durante a jornada. O RH e seu gestor veem exatamente isto, nada mais.'}
          </p>
        </div>
        <FiltroPeriodo valor={periodo} aoMudar={setPeriodo} />
      </div>
      {consulta.error && <Mensagem tipo="erro">{mensagemDeErro(consulta.error)}</Mensagem>}
      {consulta.isLoading && <div className="esqueleto esqueleto-pessoa" />}
      {consulta.data && (
        <ResumoDaAtividade resumo={consulta.data} fuso={fuso} de={de} ate={ate} podeJustificar={!colaboradorId}
          vazio={colaboradorId ? 'Nenhuma medição neste período.' : 'Nenhuma medição neste período. A medição acontece na tela "Bater ponto", no Chrome ou Edge do computador autorizado, com a jornada aberta.'} />
      )}
    </section>
  );
}
