import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Avatar, Mensagem, Vazio, useTitulo } from '../componentes/comuns';
import { IconeBusca, IconeMais, IconePessoas, IconeX } from '../componentes/icones';
import { api } from '../nucleo/api';
import { JORNADA, dataBr, mensagemDeErro } from '../nucleo/formato';
import { Perfil } from '../nucleo/tipos';
import { Dica } from '../componentes/Dica';

type Filtro = 'ativos' | 'desligados' | 'todos';

/** RF08: cadastro de colaboradores. A jornada é a mesma para todos: 8 h/dia, 5x2. */
export function Colaboradores() {
  useTitulo('Colaboradores');
  const navegar = useNavigate();
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('ativos');
  const [novoAberto, setNovoAberto] = useState(false);
  const consulta = useQuery({ queryKey: ['colaboradores'], queryFn: api.colaboradores });
  const lista = useMemo(() => consulta.data ?? [], [consulta.data]);
  const ativos = lista.filter((c) => !c.dataDesligamento).length;

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return lista
      .filter((c) => filtro === 'todos' || (filtro === 'ativos' ? !c.dataDesligamento : !!c.dataDesligamento))
      .filter((c) => !termo || [c.nome, c.email, c.matricula, c.cargo ?? ''].some((v) => v.toLowerCase().includes(termo)));
  }, [lista, busca, filtro]);

  return (
    <div className="pagina">
      <div className="topo-pagina">
        <div>
          <h1>Colaboradores</h1>
          <p>{ativos} ativos. Jornada de todos: {JORNADA.horasPorDia}h por dia, escala {JORNADA.escala}, {JORNADA.horasSemanais}h semanais, {JORNADA.horasMensais}h mensais.</p>
        </div>
        <button type="button" className="botao primario" onClick={() => setNovoAberto(true)}><IconeMais />Novo colaborador</button>
      </div>

      <div className="barra-ferramentas">
        <div className="busca"><IconeBusca /><input type="search" placeholder="Buscar por nome, e-mail, matrícula ou cargo" aria-label="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
        <div className="segmentado" role="group" aria-label="Situação">
          {([['ativos', 'Ativos', ativos], ['desligados', 'Desligados', lista.length - ativos], ['todos', 'Todos', lista.length]] as const).map(([v, r, n]) => (
            <button key={v} type="button" aria-pressed={filtro === v} onClick={() => setFiltro(v)}>{r}<span className="contagem">{n}</span></button>
          ))}
        </div>
      </div>
      {consulta.error && <Mensagem tipo="erro">{mensagemDeErro(consulta.error)}</Mensagem>}

      <div className="cartao">
        <table className="tabela responsiva">
          <thead><tr><th>Colaborador</th><th>Matrícula</th><th>Cargo</th><th>Entrada prevista</th><th>Admissão</th><th>Situação</th></tr></thead>
          <tbody>
            {filtrados.map((c) => (
              <tr key={c.id} className="clicavel" tabIndex={0} onClick={() => navegar(`/colaboradores/${c.id}`)}
                onKeyDown={(e) => e.key === 'Enter' && navegar(`/colaboradores/${c.id}`)}>
                <td className="principal-celula">
                  <div className="pessoa-celula"><Avatar nome={c.nome} /><div><strong>{c.nome}</strong><span>{c.email}</span></div></div>
                </td>
                <td data-rotulo="Matrícula" className="num">{c.matricula}</td>
                <td data-rotulo="Cargo">{c.cargo || '—'}</td>
                <td data-rotulo="Entrada prevista" className="num">{c.entradaPrevista?.slice(0, 5) ?? '—'}</td>
                <td data-rotulo="Admissão" className="num">{dataBr(c.dataAdmissao)}</td>
                <td data-rotulo="Situação">
                  <span className="selos">
                    {c.dataDesligamento ? <span className="selo">Desligado em {dataBr(c.dataDesligamento)}</span> : <span className="selo sucesso">Ativo</span>}
                    {c.facial && <Dica conteudo="Rosto cadastrado" detalhe="Entra no computador autorizado pelo reconhecimento facial"><span className="selo">Rosto</span></Dica>}
                    {c.perfil === 'RH' && <Dica conteudo="Perfil RH" detalhe="Vê e administra todos os colaboradores da empresa"><span className="selo marca">RH</span></Dica>}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtrados.length === 0 && <Vazio icone={<IconePessoas />}>{consulta.isLoading ? 'Carregando…' : 'Ninguém encontrado.'}</Vazio>}
      </div>

      {novoAberto && <NovoColaborador aoFechar={() => setNovoAberto(false)} aoCriar={(id) => navegar(`/colaboradores/${id}`)} />}
    </div>
  );
}

function NovoColaborador({ aoFechar, aoCriar }: { aoFechar: () => void; aoCriar: (id: string) => void }) {
  const consultas = useQueryClient();
  const [dados, setDados] = useState({ nome: '', email: '', matricula: '', cargo: '', dataAdmissao: '', perfil: 'COLABORADOR' as Perfil, entradaPrevista: '', senha: '' });
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const campo = (nome: keyof typeof dados) => ({ value: dados[nome], onChange: (e: { target: { value: string } }) => setDados({ ...dados, [nome]: e.target.value }) });
  const valido = dados.nome && dados.email && dados.matricula && dados.dataAdmissao && (!dados.senha || dados.senha.length >= 10);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro('');
    try {
      const c = await api.criarColaborador({
        nome: dados.nome.trim(), email: dados.email.trim(), matricula: dados.matricula.trim(), cargo: dados.cargo.trim() || undefined,
        dataAdmissao: dados.dataAdmissao, perfil: dados.perfil, entradaPrevista: dados.entradaPrevista || undefined, senha: dados.senha || undefined,
      });
      await consultas.invalidateQueries({ queryKey: ['colaboradores'] });
      aoCriar(c.id);
    } catch (er) {
      setErro(mensagemDeErro(er));
      setSalvando(false);
    }
  }

  return (
    <div className="sobreposicao" onClick={aoFechar} role="presentation">
      <form className="gaveta" onSubmit={salvar} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="titulo-novo">
        <div className="gaveta-cabecalho">
          <div><h2 id="titulo-novo">Novo colaborador</h2><p>Depois, defina o PIN e autorize o computador na página dele.</p></div>
          <Dica conteudo="Fechar" rotulo lado="esquerda"><button type="button" className="botao-icone" aria-label="Fechar" onClick={aoFechar}><IconeX /></button></Dica>
        </div>
        <div className="grade-form">
          <label>Nome completo<input {...campo('nome')} required autoFocus /></label>
          <label>E-mail<input type="email" {...campo('email')} required /></label>
          <label>Matrícula<input {...campo('matricula')} required /></label>
          <label>Cargo<input {...campo('cargo')} /></label>
          <label>Admissão<input type="date" {...campo('dataAdmissao')} required /></label>
          <label>Perfil<select {...campo('perfil')}><option value="COLABORADOR">Colaborador</option><option value="RH">RH</option></select></label>
          <label>Entrada prevista<input type="time" {...campo('entradaPrevista')} /><span className="ajuda">Opcional. Sem ela, não se calcula atraso.</span></label>
          <label>Senha do sistema<input type="password" {...campo('senha')} autoComplete="new-password" minLength={10} /><span className="ajuda">Opcional, mín. 10 caracteres.</span></label>
        </div>
        <Mensagem tipo="info">Jornada: <strong>{JORNADA.horasPorDia}h por dia, {JORNADA.escala}</strong> (segunda a sexta), {JORNADA.horasSemanais}h semanais e {JORNADA.horasMensais}h mensais, igual para todos.</Mensagem>
        <p className="nota">Sem senha, a pessoa entra só por PIN, CPF ou RG no computador autorizado. Com senha, também vê o próprio saldo de qualquer navegador.</p>
        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
        <div className="gaveta-rodape">
          <button type="button" className="botao fantasma" onClick={aoFechar}>Cancelar</button>
          <button type="submit" className="botao primario" disabled={!valido || salvando}>{salvando ? 'Salvando…' : 'Cadastrar'}</button>
        </div>
      </form>
    </div>
  );
}
