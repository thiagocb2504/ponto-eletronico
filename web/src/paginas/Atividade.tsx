import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Avatar, Kpi, Mensagem, Vazio, useTitulo } from '../componentes/comuns';
import { BarraAtividade, FiltroPeriodo, LegendaAtividade, Periodo, intervaloDe } from '../componentes/atividade';
import { DicaInfo } from '../componentes/Dica';
import { IconeAlerta, IconeAtividade, IconeCheck } from '../componentes/icones';
import { api } from '../nucleo/api';
import { horas, mensagemDeErro } from '../nucleo/formato';
import { ehRh, useFuso, useSessao } from '../nucleo/sessao';

/**
 * RF10: média de tempo ocioso por colaborador e alertas acima de 25 min (RH: empresa; gestor: a própria equipe).
 * Só indicador agregado: nada de tela, tecla, aba ou URL. Cada pessoa vê o mesmo em "Meu ponto".
 */
export function Atividade() {
  useTitulo('Atividade');
  const fuso = useFuso();
  const rh = ehRh(useSessao());
  const navegar = useNavigate();
  const [periodo, setPeriodo] = useState<Periodo>('semana');
  const { de, ate, rotulo } = intervaloDe(periodo, fuso);
  const consulta = useQuery({ queryKey: ['atividade-equipe', de, ate], queryFn: () => api.atividadeEquipe(de, ate) });
  const linhas = useMemo(() => consulta.data ?? [], [consulta.data]);
  const medidos = linhas.filter((l) => l.diasMedidos > 0);
  const maior = Math.max(...medidos.map((l) => l.ativoMin + l.ociosoMin), 60);
  const totalAtivo = medidos.reduce((s, l) => s + l.ativoMin, 0);
  const totalOcioso = medidos.reduce((s, l) => s + l.ociosoMin, 0);
  const alertas = medidos.reduce((s, l) => s + l.alertas, 0);
  const pendentes = medidos.reduce((s, l) => s + l.alertasPendentes, 0);
  const mediaEquipe = medidos.length ? Math.round(medidos.reduce((s, l) => s + l.mediaOciosaDiaMin, 0) / medidos.length) : 0;

  return (
    <div className="pagina">
      <div className="topo-pagina">
        <div>
          <h1>Atividade</h1>
          <p>Quanto do tempo de jornada cada pessoa passou usando o computador, {rotulo}. É só um indicador: o sistema nunca vê tela, teclas, abas ou sites, e cada pessoa vê os próprios números.</p>
        </div>
        <FiltroPeriodo valor={periodo} aoMudar={setPeriodo} />
      </div>
      {consulta.error && <Mensagem tipo="erro">{mensagemDeErro(consulta.error)}</Mensagem>}

      <section className="heroi" aria-labelledby="titulo-atv-heroi">
        <div className="heroi-atividade">
          <div className="empilhar">
            <span className="heroi-rotulo">Média ociosa por dia, {rh ? 'na empresa' : 'na equipe'}</span>
            <h2 id="titulo-atv-heroi" className="heroi-numero">{horas(mediaEquipe)}</h2>
            <p>{medidos.length} de {linhas.length} {linhas.length === 1 ? 'pessoa medida' : 'pessoas medidas'}. Tempo medido: {horas(totalAtivo + totalOcioso)}, dos quais {horas(totalOcioso)} ocioso.</p>
          </div>
          <div className="heroi-alertas">
            <span className="heroi-rotulo">Alertas acima de 25 min</span>
            <strong className="heroi-numero">{alertas}</strong>
            <span className="linha">{pendentes ? <><IconeAlerta />{pendentes} sem justificativa</> : alertas ? <><IconeCheck />todos justificados</> : 'nenhum no período'}</span>
          </div>
        </div>
      </section>

      <div className="kpis">
        <Kpi rotulo="Ativo" valor={horas(totalAtivo)} detalhe="Soma da equipe" />
        <Kpi rotulo="Ocioso" valor={horas(totalOcioso)} detalhe={totalAtivo + totalOcioso ? `${Math.round((totalOcioso / (totalAtivo + totalOcioso)) * 100)}% do tempo medido` : '—'} />
        <Kpi rotulo="Sem medição" valor={linhas.length - medidos.length}
          explicacao={{ conteudo: 'Pessoas sem nenhum trecho medido no período', detalhe: 'Navegador sem suporte (só Chrome e Edge no computador), permissão não dada ou sem jornada aberta.' }} />
      </div>

      <section className="cartao" aria-labelledby="titulo-atv-pessoas">
        <div className="cartao-cabecalho">
          <div>
            <h2 id="titulo-atv-pessoas" className="linha">Por pessoa
              <DicaInfo sobre="Alerta" conteudo="Alerta não é punição" detalhe="Ociosidade acima de 25 minutos pede justificativa do colaborador (reunião, chamada, pausa). Não entra em avaliação." />
            </h2>
            <p>Mesma escala de horas para todos. Clique para ver o dia a dia.</p>
          </div>
          <LegendaAtividade />
        </div>
        {!consulta.isLoading && !linhas.length && <div className="cartao-corpo"><Vazio icone={<IconeAtividade />}>Ninguém para acompanhar.</Vazio></div>}
        {linhas.length > 0 && (
          <table className="tabela responsiva">
            <thead><tr><th>Colaborador</th><th className="col-grafico">Ativo e ocioso</th><th className="num">Média ociosa/dia</th><th className="num">Dias</th><th>Alertas</th></tr></thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.colaboradorId} className="clicavel" tabIndex={0} onClick={() => navegar(`/colaboradores/${l.colaboradorId}?aba=atividade`)}
                  onKeyDown={(e) => e.key === 'Enter' && navegar(`/colaboradores/${l.colaboradorId}?aba=atividade`)}>
                  <td className="principal-celula"><div className="pessoa-celula"><Avatar nome={l.nome} /><div><strong>{l.nome}</strong><span>Matrícula {l.matricula}</span></div></div></td>
                  <td data-rotulo="Ativo e ocioso" className="col-grafico">
                    {l.diasMedidos ? <BarraAtividade ativoMin={l.ativoMin} ociosoMin={l.ociosoMin} maxMin={maior} titulo={l.nome} /> : <span className="nota">Sem medição</span>}
                  </td>
                  <td data-rotulo="Média ociosa/dia" className="num">{l.diasMedidos ? horas(l.mediaOciosaDiaMin) : '—'}</td>
                  <td data-rotulo="Dias" className="num">{l.diasMedidos}</td>
                  <td data-rotulo="Alertas" className={l.alertas === 0 ? 'sem-valor' : undefined}>
                    {l.alertas === 0 ? <span className="nota">—</span>
                      : l.alertasPendentes ? <span className="selo alerta"><IconeAlerta />{l.alertas} · {l.alertasPendentes} sem justificativa</span>
                        : <span className="selo sucesso"><IconeCheck />{l.alertas} justificado{l.alertas > 1 ? 's' : ''}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
