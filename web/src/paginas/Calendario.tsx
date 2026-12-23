import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { Mensagem, useTitulo } from '../componentes/comuns';
import { Dica } from '../componentes/Dica';
import { IconeBandeira, IconeEsquerda, IconeDireita, IconeEstrela, IconeMais, IconeX } from '../componentes/icones';
import { Seletor } from '../componentes/Seletor';
import { api } from '../nucleo/api';
import { ROTULO_ABRANGENCIA, dataBr, diaCurto, diasEntre, hoje, mensagemDeErro, nomeDoMes } from '../nucleo/formato';
import { ehRh, useFuso, useSessao } from '../nucleo/sessao';
import { Feriado } from '../nucleo/tipos';
import { CampoData } from '../componentes/CamposDataHora';

const SEMANA = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
type Editavel = 'ESTADUAL' | 'MUNICIPAL' | 'EMPRESA';

/**
 * Calendário da empresa: feriados nacionais (calculados, inclusive Páscoa e Sexta-feira da Paixão) e os
 * estaduais, municipais e da empresa, que o RH cadastra. Feriado tira a jornada prevista do dia (sem falta);
 * quem trabalhar ganha o dia como extra de 100% na folha.
 */
export function Calendario() {
  useTitulo('Calendário');
  const fuso = useFuso();
  const rh = ehRh(useSessao());
  const consultas = useQueryClient();
  const hojeData = hoje(fuso);
  const [ano, setAno] = useState(Number(hojeData.slice(0, 4)));
  const [data, setData] = useState('');
  const [nome, setNome] = useState('');
  const [abrangencia, setAbrangencia] = useState<Editavel>('MUNICIPAL');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const cal = useQuery({ queryKey: ['calendario', ano], queryFn: () => api.calendario(ano) });

  const feriados = cal.data?.feriados ?? [];
  const porData = new Map(feriados.map((f) => [f.data, f]));
  const proximo = feriados.find((f) => f.data >= hojeData);
  const daEmpresa = feriados.filter((f) => f.abrangencia !== 'NACIONAL').length;
  const emDiaUtil = feriados.filter((f) => { const d = new Date(`${f.data}T12:00:00Z`).getUTCDay(); return d >= 1 && d <= 5; }).length;

  async function executar(acao: () => Promise<unknown>) {
    setOcupado(true);
    setErro('');
    try {
      await acao();
      await consultas.invalidateQueries({ queryKey: ['calendario'] });
      await consultas.invalidateQueries({ queryKey: ['espelho'] });
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setOcupado(false);
    }
  }

  function adicionar(e: FormEvent) {
    e.preventDefault();
    void executar(async () => {
      await api.adicionarFeriado(data, nome.trim(), abrangencia);
      setData('');
      setNome('');
    });
  }

  return (
    <div className="pagina">
      <section className="heroi heroi-calendario" aria-labelledby="titulo-calendario">
        <div className="empilhar">
          <span className="heroi-rotulo">Calendário da empresa</span>
          <div className="mes-nav heroi-mes">
            <Dica conteudo="Ano anterior" rotulo><button type="button" className="botao-icone" aria-label="Ano anterior" onClick={() => setAno(ano - 1)}><IconeEsquerda /></button></Dica>
            <h1 id="titulo-calendario">{ano}</h1>
            <Dica conteudo="Próximo ano" rotulo><button type="button" className="botao-icone" aria-label="Próximo ano" onClick={() => setAno(ano + 1)}><IconeDireita /></button></Dica>
          </div>
          {proximo && (
            <p className="proximo-feriado">
              <IconeBandeira />Próximo feriado: <strong>{proximo.nome}</strong>, {diaCurto(proximo.data)}
              {proximo.data === hojeData ? ' · hoje' : ` · em ${diasEntre(hojeData, proximo.data) - 1} ${diasEntre(hojeData, proximo.data) - 1 === 1 ? 'dia' : 'dias'}`}
            </p>
          )}
        </div>
        <div className="heroi-numeros">
          <div><strong>{feriados.length}</strong><span>feriados no ano</span></div>
          <div><strong>{emDiaUtil}</strong><span>caem em dia útil</span></div>
          <div><strong>{daEmpresa}</strong><span>estaduais, municipais ou da empresa</span></div>
        </div>
      </section>

      {(erro || cal.error) && <Mensagem tipo="erro">{erro || mensagemDeErro(cal.error)}</Mensagem>}

      <div className="grade-calendario">
        <section className="cartao" aria-labelledby="titulo-meses">
          <div className="cartao-cabecalho">
            <div><h2 id="titulo-meses">O ano inteiro</h2><p>Passe o mouse ou toque num dia marcado para ver o feriado.</p></div>
            <div className="legenda"><span><i className="leg-feriado" />Feriado</span><span><i className="leg-fim-semana" />Fim de semana</span></div>
          </div>
          <div className="cartao-corpo meses-ano">
            {Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`).map((mes) => (
              <MiniMes key={mes} mes={mes} porData={porData} hoje={hojeData} />
            ))}
          </div>
        </section>

        <aside className="empilhar">
          {rh && (
            <form className="cartao cartao-corpo empilhar" onSubmit={adicionar} aria-labelledby="titulo-novo-feriado">
              <h2 id="titulo-novo-feriado">Adicionar feriado</h2>
              <div className="grade-form">
                <CampoData rotulo="Dia" valor={data} aoMudar={setData} obrigatorio />
                <Seletor rotulo="Abrangência" valor={abrangencia} aoMudar={setAbrangencia} opcoes={[
                  { valor: 'MUNICIPAL', rotulo: 'Municipal', detalhe: 'Só na cidade da empresa', icone: <IconeBandeira /> },
                  { valor: 'ESTADUAL', rotulo: 'Estadual', detalhe: 'No estado inteiro', icone: <IconeBandeira /> },
                  { valor: 'EMPRESA', rotulo: 'Da empresa', detalhe: 'Folga dada pela empresa', icone: <IconeEstrela /> },
                ]} />
              </div>
              <label>Nome<input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} required placeholder="Ex.: Aniversário da cidade" /></label>
              <button type="submit" className="botao primario" disabled={ocupado || !data || !nome.trim()}><IconeMais />Adicionar</button>
              {!!cal.data?.sugestoes.length && (
                <div className="sugestoes">
                  <span className="nota">Pontos facultativos comuns, com um clique:</span>
                  <div className="chips">
                    {cal.data.sugestoes.map((s) => (
                      <Dica key={s.data} conteudo={`Adicionar ${s.nome}`} detalhe={`${diaCurto(s.data)} · entra como feriado da empresa`}>
                        <button type="button" className="chip" disabled={ocupado} onClick={() => void executar(() => api.adicionarFeriado(s.data, s.nome, 'EMPRESA'))}>
                          <IconeMais />{s.nome.replace(' (segunda-feira)', ' seg').replace(' (terça-feira)', ' ter')} · {dataBr(s.data).slice(0, 5)}
                        </button>
                      </Dica>
                    ))}
                  </div>
                </div>
              )}
            </form>
          )}

          <section className="cartao" aria-labelledby="titulo-lista-feriados">
            <div className="cartao-cabecalho"><div><h2 id="titulo-lista-feriados">Feriados de {ano}</h2><p>Nacionais são automáticos.</p></div></div>
            <ol className="lista-feriados">
              {feriados.map((f) => (
                <li key={f.data} className={`${f.data < hojeData ? 'passado' : ''}${f === proximo ? ' proximo' : ''}`}>
                  <span className="feriado-data"><strong>{f.data.slice(8)}</strong>{nomeDoMes(f.data.slice(0, 7)).slice(0, 3)}</span>
                  <div className="feriado-texto">
                    <strong>{f.nome}</strong>
                    <span>{diaCurto(f.data).split(',')[0]} · <span className={`abrangencia ${f.abrangencia.toLowerCase()}`}>{ROTULO_ABRANGENCIA[f.abrangencia]}</span></span>
                  </div>
                  {rh && f.removivel && f.id && (
                    <Dica conteudo="Remover feriado" rotulo lado="esquerda">
                      <button type="button" className="botao-icone" aria-label={`Remover ${f.nome}`} disabled={ocupado} onClick={() => void executar(() => api.removerFeriado(f.id!))}><IconeX /></button>
                    </Dica>
                  )}
                </li>
              ))}
            </ol>
            {cal.isLoading && <div className="esqueleto esqueleto-lista" />}
          </section>
        </aside>
      </div>
    </div>
  );
}

function MiniMes({ mes, porData, hoje: hojeData }: { mes: string; porData: Map<string, Feriado>; hoje: string }) {
  const [a, m] = mes.split('-').map(Number);
  const total = new Date(Date.UTC(a!, m!, 0)).getUTCDate();
  const vazio = (new Date(Date.UTC(a!, m! - 1, 1)).getUTCDay() + 6) % 7;
  const quantos = [...porData.keys()].filter((d) => d.startsWith(mes)).length;
  return (
    <div className={`mini-mes${mes === hojeData.slice(0, 7) ? ' atual' : ''}`}>
      <div className="mini-mes-titulo"><strong>{nomeDoMes(mes)}</strong>{quantos > 0 && <span>{quantos} {quantos === 1 ? 'feriado' : 'feriados'}</span>}</div>
      <div className="mini-grade" role="grid" aria-label={`${nomeDoMes(mes)} de ${a}`}>
        {SEMANA.map((s, i) => <span key={i} className="mini-semana" aria-hidden="true">{s}</span>)}
        {Array.from({ length: vazio }, (_, i) => <span key={`v${i}`} aria-hidden="true" />)}
        {Array.from({ length: total }, (_, i) => {
          const data = `${mes}-${String(i + 1).padStart(2, '0')}`;
          const f = porData.get(data);
          const semana = (vazio + i) % 7;
          const cls = `mini-dia${semana >= 5 ? ' fds' : ''}${f ? ` feriado ${f.abrangencia.toLowerCase()}` : ''}${data === hojeData ? ' hoje' : ''}`;
          const dia = <span key={data} role="gridcell" className={cls} aria-label={f ? `${i + 1}: ${f.nome}` : undefined}>{i + 1}</span>;
          return f ? <Dica key={data} conteudo={f.nome} detalhe={`${diaCurto(data)} · ${ROTULO_ABRANGENCIA[f.abrangencia]}`}>{dia}</Dica> : dia;
        })}
      </div>
    </div>
  );
}
