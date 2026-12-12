import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ROTULO_SITUACAO_FECHAMENTO, dataHora, horas, maiuscula, mensagemDeErro, nomeCompetencia, saldo } from '../nucleo/formato';
import { useFuso } from '../nucleo/sessao';
import { api } from '../nucleo/api';
import { Mensagem } from './comuns';
import { IconeCadeado, IconeCheck, IconeCofre, IconeX } from './icones';

/**
 * "De acordo" do colaborador com o mês fechado pelo RH, e o banco de horas. O mês aguardando resposta vem em
 * destaque; os anteriores ficam numa lista curta.
 */
export function MeusFechamentos() {
  const fuso = useFuso();
  const consultas = useQueryClient();
  const lista = useQuery({ queryKey: ['meus-fechamentos'], queryFn: api.meusFechamentos });
  const [contestando, setContestando] = useState(false);
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const todos = lista.data ?? [];
  if (!todos.length) return null;
  const aberto = todos.find((f) => f.situacao === 'AGUARDANDO');
  const ultimo = todos[0]!;

  async function responder(deAcordo: boolean) {
    setEnviando(true);
    setErro('');
    try {
      await api.responderFechamento(aberto!.id, deAcordo, deAcordo ? undefined : texto.trim());
      setContestando(false);
      setTexto('');
      await consultas.invalidateQueries({ queryKey: ['meus-fechamentos'] });
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className={`cartao fechamento-meu${aberto ? ' aguardando' : ''}`} aria-labelledby="titulo-meu-fech">
      <div className="fechamento-meu-grade">
        <div className="banco-horas">
          <span className="banco-icone"><IconeCofre /></span>
          <span className="rotulo">Banco de horas</span>
          <strong className={ultimo.saldoFinalMin < 0 ? 'negativo' : ultimo.saldoFinalMin > 0 ? 'positivo' : ''}>{saldo(ultimo.saldoFinalMin)}</strong>
          <span className="nota">até {nomeCompetencia(ultimo.competencia)}</span>
        </div>

        <div className="empilhar">
          {aberto ? (
            <>
              <h2 id="titulo-meu-fech" className="linha"><IconeCadeado />O RH fechou {nomeCompetencia(aberto.competencia)}</h2>
              <p>Confira os números do mês no calendário abaixo. Se estiver tudo certo, dê o seu "de acordo".</p>
              <dl className="numeros-fech">
                <div><dt>Trabalhado</dt><dd>{horas(aberto.trabalhadoMin)}<small> de {horas(aberto.previstoMin)}</small></dd></div>
                <div><dt>Saldo do mês</dt><dd className={aberto.saldoPeriodoMin < 0 ? 'negativo' : 'positivo'}>{saldo(aberto.saldoPeriodoMin)}</dd></div>
                <div><dt>Extras</dt><dd>{horas(aberto.extrasMin)}{aberto.extras100Min > 0 && <small> ({horas(aberto.extras100Min)} a 100%)</small>}</dd></div>
                <div><dt>Faltas · atrasos</dt><dd>{aberto.faltas} · {aberto.atrasos}</dd></div>
              </dl>
              {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
              {contestando ? (
                <div className="empilhar">
                  <label>O que está errado?
                    <textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={500} autoFocus
                      placeholder="Ex.: no dia 12 eu trabalhei até as 19h, mas não aparece." />
                  </label>
                  <div className="linha">
                    <button type="button" className="botao fantasma" onClick={() => setContestando(false)}>Voltar</button>
                    <button type="button" className="botao perigo" disabled={!texto.trim() || enviando} onClick={() => void responder(false)}>Enviar contestação</button>
                  </div>
                </div>
              ) : (
                <div className="linha">
                  <button type="button" className="botao primario" disabled={enviando} onClick={() => void responder(true)}><IconeCheck />Conferi, estou de acordo</button>
                  <button type="button" className="botao fantasma" onClick={() => setContestando(true)}><IconeX />Contestar</button>
                </div>
              )}
            </>
          ) : (
            <>
              <h2 id="titulo-meu-fech">Meses fechados</h2>
              <ul className="historico-fech">
                {todos.slice(0, 4).map((f) => {
                  const [rotulo, tom] = ROTULO_SITUACAO_FECHAMENTO[f.situacao];
                  return (
                    <li key={f.id}>
                      <strong>{maiuscula(nomeCompetencia(f.competencia))}</strong>
                      <span className={`delta ${f.saldoPeriodoMin < 0 ? 'negativo' : f.saldoPeriodoMin > 0 ? 'positivo' : 'neutro'}`}>{saldo(f.saldoPeriodoMin)}</span>
                      <span className={`selo ${tom}`}>{rotulo}</span>
                      {f.respondidoEm && <span className="nota">{dataHora(f.respondidoEm, fuso)}</span>}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
