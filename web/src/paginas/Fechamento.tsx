import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { Avatar, Mensagem, Vazio, useTitulo } from '../componentes/comuns';
import { Dica, DicaInfo } from '../componentes/Dica';
import { IconeAlerta, IconeCadeado, IconeCheck, IconeDownload, IconeEsquerda, IconeDireita, IconeTabela, IconeX } from '../componentes/icones';
import { api } from '../nucleo/api';
import {
  ROTULO_SITUACAO_FECHAMENTO, dataBr, hoje, horas, maiuscula, mensagemDeErro, mesAnteriorDe, nomeCompetencia, saldo,
} from '../nucleo/formato';
import { useFuso } from '../nucleo/sessao';
import { LinhaFechamento } from '../nucleo/tipos';

type Estado = 'acordo' | 'aguardando' | 'contestado' | 'pronto' | 'pendente';

function estadoDe(l: LinhaFechamento): Estado {
  if (l.fechamento) {
    return l.fechamento.situacao === 'DE_ACORDO' ? 'acordo' : l.fechamento.situacao === 'CONTESTADO' ? 'contestado' : 'aguardando';
  }
  return l.pendencias.length ? 'pendente' : 'pronto';
}

const ESTADOS: { chave: Estado; rotulo: string }[] = [
  { chave: 'acordo', rotulo: 'De acordo' },
  { chave: 'aguardando', rotulo: 'Aguardando "de acordo"' },
  { chave: 'contestado', rotulo: 'Contestados' },
  { chave: 'pronto', rotulo: 'Prontos para fechar' },
  { chave: 'pendente', rotulo: 'Com pendências' },
];

const mesSeguinte = (m: string) => { const [a, n] = m.split('-').map(Number); return n === 12 ? `${a! + 1}-01` : `${a}-${String(n! + 1).padStart(2, '0')}`; };

/**
 * Fechamento do mês (fase 7): o RH fecha quem está sem pendências, o banco de horas avança e cada colaborador
 * confere e dá o "de acordo" (ou contesta). Mês fechado trava ajustes e ausências até ser reaberto.
 */
export function Fechamento() {
  useTitulo('Fechamento do mês');
  const fuso = useFuso();
  const consultas = useQueryClient();
  const mesAtual = hoje(fuso).slice(0, 7);
  const [competencia, setCompetencia] = useState(mesAnteriorDe(mesAtual));
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [reabrindo, setReabrindo] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro' | 'aviso'; texto: string } | null>(null);
  const painel = useQuery({ queryKey: ['fechamento', competencia], queryFn: () => api.painelFechamento(competencia) });

  const linhas = painel.data ?? [];
  const contagem = Object.fromEntries(ESTADOS.map((e) => [e.chave, linhas.filter((l) => estadoDe(l) === e.chave).length])) as Record<Estado, number>;
  const fechados = contagem.acordo + contagem.aguardando + contagem.contestado;
  const podeFechar = competencia < mesAtual;

  async function executar(chave: string, acao: () => Promise<string | void>) {
    setOcupado(chave);
    setMsg(null);
    try {
      const texto = await acao();
      if (texto) setMsg({ tipo: 'ok', texto });
      await consultas.invalidateQueries({ queryKey: ['fechamento', competencia] });
    } catch (e) {
      setMsg({ tipo: 'erro', texto: mensagemDeErro(e) });
    } finally {
      setOcupado(null);
    }
  }

  const fecharTodos = () => executar('todos', async () => {
    const r = await api.fechar(competencia);
    const ok = r.filter((x) => x.fechado).length;
    return ok ? `${ok} ${ok === 1 ? 'colaborador fechado' : 'colaboradores fechados'}. Cada um vê o fechamento em "Meu ponto" e dá o "de acordo".` : 'Ninguém estava pronto para fechar.';
  });

  return (
    <div className="pagina">
      <section className="heroi heroi-fechamento" aria-labelledby="titulo-fechamento">
        <div className="fechamento-topo">
          <div className="empilhar">
            <span className="heroi-rotulo">Fechamento e banco de horas</span>
            <div className="mes-nav heroi-mes">
              <Dica conteudo="Mês anterior" rotulo><button type="button" className="botao-icone" aria-label="Mês anterior" onClick={() => setCompetencia(mesAnteriorDe(competencia))}><IconeEsquerda /></button></Dica>
              <h1 id="titulo-fechamento">{maiuscula(nomeCompetencia(competencia))}</h1>
              <Dica conteudo="Próximo mês" rotulo desativada={mesSeguinte(competencia) > mesAtual}><button type="button" className="botao-icone" aria-label="Próximo mês" disabled={mesSeguinte(competencia) > mesAtual} onClick={() => setCompetencia(mesSeguinte(competencia))}><IconeDireita /></button></Dica>
            </div>
            <p>{linhas.length ? `${fechados} de ${linhas.length} ${linhas.length === 1 ? 'pessoa fechada' : 'pessoas fechadas'}` : 'Ninguém com contrato neste mês'}
              {!podeFechar && ' · o mês ainda não terminou: aqui é só a prévia'}</p>
          </div>
          <div className="fechamento-acoes">
            <Dica conteudo="Fechar todos os prontos" detalhe="Quem tem dia com marcação faltando fica aberto até o ajuste ser aprovado." desativada={!podeFechar || !contagem.pronto}>
              <button type="button" className="botao acao-heroi" disabled={!podeFechar || !contagem.pronto || !!ocupado} onClick={() => void fecharTodos()}>
                <IconeCadeado />{ocupado === 'todos' ? 'Fechando…' : `Fechar ${contagem.pronto || ''} ${contagem.pronto === 1 ? 'pronto' : 'prontos'}`}
              </button>
            </Dica>
            <Dica conteudo="Planilha para a folha de pagamento" detalhe="CSV com horas, extras 50% e 100%, faltas, férias, atestados e banco de horas. Abre no Excel.">
              <button type="button" className="botao fantasma-heroi" disabled={!!ocupado} onClick={() => void executar('csv', async () => { await api.folha(competencia); })}>
                <IconeDownload />Exportar para a folha
              </button>
            </Dica>
          </div>
        </div>

        {linhas.length > 0 && (
          <div className="barra-estados" role="img" aria-label={ESTADOS.map((e) => `${e.rotulo}: ${contagem[e.chave]}`).join(', ')}>
            {ESTADOS.filter((e) => contagem[e.chave]).map((e) => (
              <span key={e.chave} className={`seg-estado ${e.chave}`} style={{ flexGrow: contagem[e.chave] }} />
            ))}
          </div>
        )}
        <ul className="legenda-estados">
          {ESTADOS.map((e) => <li key={e.chave}><i className={`ponto-estado-fech ${e.chave}`} />{e.rotulo}<strong>{contagem[e.chave]}</strong></li>)}
        </ul>
      </section>

      {msg && <Mensagem tipo={msg.tipo}>{msg.texto}</Mensagem>}
      {painel.error && <Mensagem tipo="erro">{mensagemDeErro(painel.error)}</Mensagem>}

      <section className="cartao" aria-labelledby="titulo-lista-fech">
        <div className="cartao-cabecalho">
          <div>
            <h2 id="titulo-lista-fech" className="linha">Colaboradores
              <DicaInfo sobre="Fechamento" conteudo="Como funciona" detalhe="Fechar tira uma foto dos totais. Ajustes e ausências naquele mês ficam travados. Para corrigir depois, reabra (o histórico fica guardado)." />
            </h2>
            <p>Banco de horas: saldo anterior mais o saldo do mês.</p>
          </div>
        </div>
        <div className="tabela-rolagem">
          <table className="tabela responsiva tabela-fechamento">
            <thead>
              <tr><th>Colaborador</th><th>Situação</th><th className="texto-direita">Trabalhado</th><th className="texto-direita">Saldo do mês</th><th className="texto-direita">Banco de horas</th><th className="texto-direita">Faltas · atrasos</th><th /></tr>
            </thead>
            <tbody>
              {linhas.map((l) => {
                const estado = estadoDe(l);
                const f = l.fechamento;
                const [rotulo, tom] = f ? ROTULO_SITUACAO_FECHAMENTO[f.situacao] : estado === 'pronto' ? ['Pronto para fechar', 'neutro'] : ['Pendências', 'perigo'];
                return (
                  <tr key={l.colaboradorId} className={`fech-${estado}`}>
                    <td className="principal-celula">
                      <Link to={`/colaboradores/${l.colaboradorId}`} className="pessoa-celula link-limpo">
                        <Avatar nome={l.nome} /><div><strong>{l.nome}</strong><span>Matrícula {l.matricula}</span></div>
                      </Link>
                      {l.pendencias.length > 0 && (
                        <ul className="pendencias-fech">
                          {l.pendencias.slice(0, 3).map((p) => <li key={p.data + p.motivo}><IconeAlerta />{dataBr(p.data).slice(0, 5)}: {p.motivo.replace('marcações inconsistentes: ', 'marcação faltando')}</li>)}
                          {l.pendencias.length > 3 && <li>+{l.pendencias.length - 3} dias</li>}
                        </ul>
                      )}
                      {f?.contestacao && <p className="contestacao">“{f.contestacao}”</p>}
                    </td>
                    <td data-rotulo="Situação"><span className={`selo ${tom}`}>{estado === 'acordo' ? <IconeCheck /> : estado === 'contestado' ? <IconeX /> : null}{rotulo}</span></td>
                    <td data-rotulo="Trabalhado" className="texto-direita num">{horas(l.trabalhadoMin)}<small> / {horas(l.previstoMin)}</small></td>
                    <td data-rotulo="Saldo do mês" className="texto-direita"><span className={`delta ${l.saldoPeriodoMin > 0 ? 'positivo' : l.saldoPeriodoMin < 0 ? 'negativo' : 'neutro'}`}>{saldo(l.saldoPeriodoMin)}</span></td>
                    <td data-rotulo="Banco de horas" className="texto-direita num banco">
                      <small>{saldo(l.saldoAnteriorMin)} →</small> <strong>{saldo(l.saldoFinalMin)}</strong>
                    </td>
                    <td data-rotulo="Faltas · atrasos" className="texto-direita num">{l.faltas} · {l.atrasos}</td>
                    <td className="acoes-linha">
                      {f ? (reabrindo === f.id ? (
                        <span className="linha">
                          <input className="motivo" placeholder="Motivo da reabertura" aria-label="Motivo da reabertura" value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus />
                          <button type="button" className="botao perigo pequeno" disabled={!motivo.trim() || !!ocupado}
                            onClick={() => void executar(f.id, async () => { await api.reabrir(f.id, motivo.trim()); setReabrindo(null); return `Fechamento de ${l.nome.split(' ')[0]} reaberto.`; })}>Reabrir</button>
                          <button type="button" className="botao fantasma pequeno" onClick={() => setReabrindo(null)}>Voltar</button>
                        </span>
                      ) : (
                        <Dica conteudo="Reabrir o mês desta pessoa" detalhe="Para aprovar um ajuste ou ausência no mês. Depois, feche de novo.">
                          <button type="button" className="botao fantasma pequeno" onClick={() => { setReabrindo(f.id); setMotivo(''); }}>Reabrir</button>
                        </Dica>
                      )) : (
                        <button type="button" className="botao pequeno" disabled={!podeFechar || estado !== 'pronto' || !!ocupado}
                          onClick={() => void executar(l.colaboradorId, async () => {
                            const [r] = await api.fechar(competencia, [l.colaboradorId]);
                            return r?.fechado ? `${l.nome.split(' ')[0]}: mês fechado.` : r?.motivo;
                          })}><IconeCadeado />Fechar</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!painel.isLoading && linhas.length === 0 && <Vazio icone={<IconeTabela />}>Nenhum colaborador com contrato em {nomeCompetencia(competencia)}.</Vazio>}
        {painel.isLoading && <div className="esqueleto esqueleto-tabela" />}
      </section>
    </div>
  );
}
