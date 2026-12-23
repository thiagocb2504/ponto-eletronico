import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { Avatar, Kpi, Mensagem, Vazio, useTitulo } from '../componentes/comuns';
import { FiltroPeriodo, Periodo, intervaloDe } from '../componentes/atividade';
import { Dica } from '../componentes/Dica';
import { IconeDownload, IconeMais, IconeMaleta, IconeX } from '../componentes/icones';
import { Seletor } from '../componentes/Seletor';
import { api } from '../nucleo/api';
import { horas, mensagemDeErro } from '../nucleo/formato';
import { ehRh, useFuso, useSessao } from '../nucleo/sessao';
import { OrigemProjeto, Projeto } from '../nucleo/tipos';

const ORIGEM: Record<OrigemProjeto, string> = { MANUAL: 'Cadastro', JIRA: 'Jira', GITHUB: 'GitHub' };

/**
 * RF11: horas de cada pessoa em cada projeto (RH: empresa; gestor: a própria equipe). As horas são o tempo
 * trabalhado (pelas marcações de ponto) enquanto a pessoa estava no projeto que escolheu (RF03).
 * O RH cadastra projetos ou importa do Jira/GitHub.
 */
export function Projetos() {
  useTitulo('Projetos');
  const fuso = useFuso();
  const rh = ehRh(useSessao());
  const navegar = useNavigate();
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [gaveta, setGaveta] = useState<'novo' | 'importar' | { editar: Projeto } | null>(null);
  const { de, ate, rotulo } = intervaloDe(periodo, fuso);
  const alocacao = useQuery({ queryKey: ['alocacao-equipe', de, ate], queryFn: () => api.alocacaoEquipe(de, ate) });
  const cadastro = useQuery({ queryKey: ['projetos'], queryFn: api.projetos, enabled: rh });
  const dados = alocacao.data;
  const maior = Math.max(...(dados?.projetos.map((p) => p.minutos) ?? []), 60);
  const semProjeto = dados?.pessoas.filter((p) => !p.projetoAtualId).length ?? 0;

  return (
    <div className="pagina">
      <div className="topo-pagina">
        <div>
          <h1>Projetos</h1>
          <p>Horas trabalhadas em cada projeto {rotulo}. A pessoa escolhe o projeto na tela de bater ponto; só conta o tempo de jornada (almoço não entra).</p>
        </div>
        <div className="linha envolver">
          <FiltroPeriodo valor={periodo} aoMudar={setPeriodo} />
          {rh && <button type="button" className="botao" onClick={() => setGaveta('importar')}><IconeDownload />Importar do Jira ou GitHub</button>}
          {rh && <button type="button" className="botao primario" onClick={() => setGaveta('novo')}><IconeMais />Novo projeto</button>}
        </div>
      </div>
      {alocacao.error && <Mensagem tipo="erro">{mensagemDeErro(alocacao.error)}</Mensagem>}

      <div className="kpis">
        <Kpi rotulo="Horas em projetos" valor={horas(dados?.totalMin ?? 0)} />
        <Kpi rotulo="Projetos com horas" valor={dados?.projetos.filter((p) => p.minutos > 0).length ?? 0} detalhe={`de ${dados?.projetos.length ?? 0} ativos`} />
        <Kpi rotulo="Pessoas sem projeto agora" valor={semProjeto} detalhe={semProjeto ? 'Ainda não escolheram na tela de ponto' : 'Todas escolheram'} />
      </div>

      <section className="cartao" aria-labelledby="titulo-por-projeto">
        <div className="cartao-cabecalho"><div><h2 id="titulo-por-projeto">Por projeto</h2><p>Quem trabalhou em cada um e quanto.</p></div></div>
        {dados && !dados.projetos.length && (
          <div className="cartao-corpo"><Vazio icone={<IconeMaleta />}>{rh ? 'Nenhum projeto ainda. Cadastre ou importe do Jira ou do GitHub.' : 'O RH ainda não cadastrou projetos.'}</Vazio></div>
        )}
        <ul className="lista-projetos">
          {dados?.projetos.map((p) => (
            <li key={p.projetoId}>
              <div className="linha entre">
                <div className="empilhar-p">
                  <strong>{p.projeto}</strong>
                  <span className="nota">{ORIGEM[p.origem]}{p.ativo ? '' : ' · encerrado'} · {p.pessoas.length} {p.pessoas.length === 1 ? 'pessoa' : 'pessoas'}</span>
                </div>
                <strong className="num">{horas(p.minutos)}</strong>
              </div>
              <Dica conteudo={p.projeto} detalhe={p.pessoas.length ? p.pessoas.map((x) => `${x.nome}: ${horas(x.minutos)}`).join(' · ') : 'Sem horas no período'}>
                <div className="barra-projeto" role="img" aria-label={`${p.projeto}: ${horas(p.minutos)}`} tabIndex={0}>
                  <span style={{ width: `${(p.minutos / maior) * 100}%` }} />
                </div>
              </Dica>
              {p.pessoas.length > 0 && (
                <div className="pessoas-projeto">
                  {p.pessoas.map((x) => <span key={x.colaboradorId} className="chip-pessoa"><Avatar nome={x.nome} tamanho="p" />{x.nome.split(' ')[0]}<small className="num">{horas(x.minutos)}</small></span>)}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="cartao" aria-labelledby="titulo-por-pessoa">
        <div className="cartao-cabecalho"><div><h2 id="titulo-por-pessoa">Por pessoa</h2><p>Projeto em que cada um está agora e as horas {rotulo}.</p></div></div>
        <table className="tabela responsiva">
          <thead><tr><th>Colaborador</th><th>Projeto agora</th><th>Horas por projeto</th><th className="num">Total</th></tr></thead>
          <tbody>
            {dados?.pessoas.map((p) => (
              <tr key={p.colaboradorId} className="clicavel" tabIndex={0} onClick={() => navegar(`/colaboradores/${p.colaboradorId}`)}
                onKeyDown={(e) => e.key === 'Enter' && navegar(`/colaboradores/${p.colaboradorId}`)}>
                <td className="principal-celula"><div className="pessoa-celula"><Avatar nome={p.nome} /><div><strong>{p.nome}</strong><span>Matrícula {p.matricula}</span></div></div></td>
                <td data-rotulo="Projeto agora">{p.projetoAtual ? <span className="selo marca">{p.projetoAtual}</span> : <span className="nota">Nenhum</span>}</td>
                <td data-rotulo="Horas por projeto" className="largura-total">{p.projetos.length ? p.projetos.map((h) => `${h.projeto} ${horas(h.minutos)}`).join(' · ') : <span className="nota">—</span>}</td>
                <td data-rotulo="Total" className="num">{horas(p.minutos)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {rh && (
        <section className="cartao" aria-labelledby="titulo-cadastro-projetos">
          <div className="cartao-cabecalho"><div><h2 id="titulo-cadastro-projetos">Cadastro</h2><p>Projeto encerrado some da tela de ponto, mas as horas ficam no histórico.</p></div></div>
          <table className="tabela responsiva">
            <thead><tr><th>Projeto</th><th>Origem</th><th>Situação</th><th /></tr></thead>
            <tbody>
              {cadastro.data?.map((p) => (
                <tr key={p.id}>
                  <td className="principal-celula"><strong>{p.nome}</strong>{p.descricao && <div className="nota">{p.descricao}</div>}</td>
                  <td data-rotulo="Origem">{ORIGEM[p.origem]}{p.idExterno ? <span className="nota num"> · {p.idExterno}</span> : null}</td>
                  <td data-rotulo="Situação"><span className={`selo ${p.ativo ? 'sucesso' : 'neutro'}`}>{p.ativo ? 'Ativo' : 'Encerrado'}</span></td>
                  <td className="acoes-celula"><button type="button" className="botao pequeno" onClick={() => setGaveta({ editar: p })}>Editar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {cadastro.data && !cadastro.data.length && <div className="cartao-corpo"><Vazio icone={<IconeMaleta />}>Nenhum projeto cadastrado.</Vazio></div>}
        </section>
      )}

      {gaveta === 'novo' && <EditarProjeto aoFechar={() => setGaveta(null)} />}
      {gaveta && typeof gaveta === 'object' && <EditarProjeto projeto={gaveta.editar} aoFechar={() => setGaveta(null)} />}
      {gaveta === 'importar' && <ImportarProjetos aoFechar={() => setGaveta(null)} />}
    </div>
  );
}

function useAtualizarProjetos() {
  const consultas = useQueryClient();
  return () => Promise.all(['projetos', 'projetos-ativos', 'alocacao-equipe'].map((k) => consultas.invalidateQueries({ queryKey: [k] })));
}

function EditarProjeto({ projeto, aoFechar }: { projeto?: Projeto; aoFechar: () => void }) {
  const atualizar = useAtualizarProjetos();
  const [nome, setNome] = useState(projeto?.nome ?? '');
  const [descricao, setDescricao] = useState(projeto?.descricao ?? '');
  const [ativo, setAtivo] = useState<'sim' | 'nao'>(projeto?.ativo === false ? 'nao' : 'sim');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      if (projeto) await api.editarProjeto(projeto.id, nome.trim(), descricao.trim(), ativo === 'sim');
      else await api.criarProjeto(nome.trim(), descricao.trim());
      await atualizar();
      aoFechar();
    } catch (er) {
      setErro(mensagemDeErro(er));
      setSalvando(false);
    }
  }

  return (
    <div className="sobreposicao" onClick={aoFechar} role="presentation">
      <form className="gaveta" onSubmit={salvar} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="titulo-projeto">
        <div className="gaveta-cabecalho">
          <div><h2 id="titulo-projeto">{projeto ? 'Editar projeto' : 'Novo projeto'}</h2><p>Aparece para todos na tela de bater ponto.</p></div>
          <Dica conteudo="Fechar" rotulo lado="esquerda"><button type="button" className="botao-icone" aria-label="Fechar" onClick={aoFechar}><IconeX /></button></Dica>
        </div>
        <label>Nome<input value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={180} autoFocus /></label>
        <label>Descrição (opcional)<input value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={500} /></label>
        {projeto && (
          <Seletor rotulo="Situação" valor={ativo} aoMudar={setAtivo} opcoes={[
            { valor: 'sim', rotulo: 'Ativo', detalhe: 'Aparece na tela de ponto' },
            { valor: 'nao', rotulo: 'Encerrado', detalhe: 'Some da tela de ponto; as horas ficam no histórico' },
          ]} />
        )}
        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
        <div className="gaveta-rodape">
          <button type="button" className="botao fantasma" onClick={aoFechar}>Cancelar</button>
          <button type="submit" className="botao primario" disabled={!nome.trim() || salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </div>
  );
}

function ImportarProjetos({ aoFechar }: { aoFechar: () => void }) {
  const atualizar = useAtualizarProjetos();
  const [origem, setOrigem] = useState<'GITHUB' | 'JIRA'>('GITHUB');
  const [conta, setConta] = useState('');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<string | null>(null);
  const [importando, setImportando] = useState(false);
  const jira = origem === 'JIRA';

  async function importar(e: FormEvent) {
    e.preventDefault();
    setImportando(true);
    setErro(null);
    try {
      const r = await api.importarProjetos(origem, conta.trim(), email.trim(), token.trim());
      setToken('');
      await atualizar();
      setResultado(r.novos ? `${r.novos} projeto(s) importado(s): ${r.nomes.slice(0, 6).join(', ')}${r.nomes.length > 6 ? '…' : ''}.${r.existentes ? ` ${r.existentes} já existia(m).` : ''}`
        : `Nada novo: ${r.existentes} projeto(s) já importado(s) antes.`);
    } catch (er) {
      setErro(mensagemDeErro(er));
    } finally {
      setImportando(false);
    }
  }

  return (
    <div className="sobreposicao" onClick={aoFechar} role="presentation">
      <form className="gaveta" onSubmit={importar} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="titulo-importar-projetos">
        <div className="gaveta-cabecalho">
          <div><h2 id="titulo-importar-projetos">Importar projetos</h2><p>Traz a lista de repositórios do GitHub ou de projetos do Jira. O token é usado só agora e não fica guardado.</p></div>
          <Dica conteudo="Fechar" rotulo lado="esquerda"><button type="button" className="botao-icone" aria-label="Fechar" onClick={aoFechar}><IconeX /></button></Dica>
        </div>
        <Seletor rotulo="De onde" valor={origem} aoMudar={(o) => { setOrigem(o); setResultado(null); }} opcoes={[
          { valor: 'GITHUB', rotulo: 'GitHub', detalhe: 'Repositórios de uma organização ou usuário' },
          { valor: 'JIRA', rotulo: 'Jira Cloud', detalhe: 'Projetos de um site *.atlassian.net' },
        ]} />
        <label>{jira ? 'Site do Jira' : 'Organização ou usuário'}
          <input value={conta} onChange={(e) => setConta(e.target.value)} required placeholder={jira ? 'minhaempresa.atlassian.net' : 'minha-empresa'} autoComplete="off" />
        </label>
        {jira && <label>E-mail da conta Atlassian<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="off" /></label>}
        <label>{jira ? 'Token de API' : 'Token (opcional, para repositórios privados)'}
          <input type="password" value={token} onChange={(e) => setToken(e.target.value)} required={jira} autoComplete="off" />
          <span className="ajuda">{jira ? 'Crie em id.atlassian.com → Segurança → Tokens de API.' : 'Token de leitura (fine-grained, "Metadata: read").'}</span>
        </label>
        {resultado && <Mensagem tipo="ok">{resultado}</Mensagem>}
        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
        <div className="gaveta-rodape">
          <button type="button" className="botao fantasma" onClick={aoFechar}>{resultado ? 'Fechar' : 'Cancelar'}</button>
          <button type="submit" className="botao primario" disabled={!conta.trim() || importando}>{importando ? 'Importando…' : 'Importar'}</button>
        </div>
      </form>
    </div>
  );
}
