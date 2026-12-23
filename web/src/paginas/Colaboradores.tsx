import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Avatar, Mensagem, Vazio, useTitulo } from '../componentes/comuns';
import { BuscaPessoas } from '../componentes/BuscaPessoas';
import { IconeEscudo, IconeEstrela, IconeMais, IconePessoas, IconeX } from '../componentes/icones';
import { Seletor } from '../componentes/Seletor';
import { api } from '../nucleo/api';
import { ehRh, useSessao } from '../nucleo/sessao';
import { dataBr, mensagemDeErro } from '../nucleo/formato';
import { Escala, Perfil } from '../nucleo/tipos';
import { ESCALAS, OPCOES_ESCALA } from '../componentes/escalas';
import { Dica } from '../componentes/Dica';
import { CampoData, CampoHora } from '../componentes/CamposDataHora';
import { ImportarPlanilha } from '../componentes/ImportarPlanilha';
import { IconeTabela } from '../componentes/icones';

type Filtro = 'ativos' | 'desligados' | 'todos';

/** RF08: cadastro de colaboradores, cada um com a sua escala (ADR 0018; a padrão é 8 h, 5x2). */
export function Colaboradores() {
  const rh = ehRh(useSessao());
  useTitulo(rh ? 'Colaboradores' : 'Minha equipe');
  const navegar = useNavigate();
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('ativos');
  const [novoAberto, setNovoAberto] = useState(false);
  const [importando, setImportando] = useState(false);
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
          <h1>{rh ? 'Colaboradores' : 'Minha equipe'}</h1>
          <p>{ativos} ativos. Cada pessoa tem a sua escala; a padrão é 8 h por dia, de segunda a sexta.</p>
        </div>
        {rh && (
          <div className="linha envolver">
            <button type="button" className="botao" onClick={() => setImportando(true)}><IconeTabela />Importar planilha</button>
            <button type="button" className="botao primario" onClick={() => setNovoAberto(true)}><IconeMais />Novo colaborador</button>
          </div>
        )}
      </div>

      <div className="barra-ferramentas">
        <BuscaPessoas valor={busca} aoMudar={setBusca} placeholder="Nome, matrícula, e-mail ou cargo"
          pessoas={lista.map((c) => ({ id: c.id, nome: c.nome, matricula: c.matricula, detalhe: c.cargo ?? undefined }))}
          aoEscolher={(p) => navegar(`/colaboradores/${p.id}`)} />
        <div className="segmentado" role="group" aria-label="Situação">
          {([['ativos', 'Ativos', ativos], ['desligados', 'Desligados', lista.length - ativos], ['todos', 'Todos', lista.length]] as const).map(([v, r, n]) => (
            <button key={v} type="button" aria-pressed={filtro === v} onClick={() => setFiltro(v)}>{r}<span className="contagem">{n}</span></button>
          ))}
        </div>
      </div>
      {consulta.error && <Mensagem tipo="erro">{mensagemDeErro(consulta.error)}</Mensagem>}

      <div className="cartao">
        <table className="tabela responsiva tres-colunas">
          <thead><tr><th>Colaborador</th><th>Matrícula</th><th>Cargo</th><th>Escala</th><th>Admissão</th><th>Situação</th></tr></thead>
          <tbody>
            {filtrados.map((c) => (
              <tr key={c.id} className="clicavel" tabIndex={0} onClick={() => navegar(`/colaboradores/${c.id}`)}
                onKeyDown={(e) => e.key === 'Enter' && navegar(`/colaboradores/${c.id}`)}>
                <td className="principal-celula">
                  <div className="pessoa-celula"><Avatar nome={c.nome} /><div><strong>{c.nome}</strong><span>{c.email}</span></div></div>
                </td>
                <td data-rotulo="Matrícula" className="num">{c.matricula}</td>
                <td data-rotulo="Cargo" className="duas-colunas">{c.cargo || '—'}</td>
                <td data-rotulo="Escala"><span className="escala-celula">{ESCALAS[c.escala]?.curto ?? c.escalaDescricao}<small className="num">{c.entradaPrevista ? `entrada ${c.entradaPrevista.slice(0, 5)}` : ''}</small></span></td>
                <td data-rotulo="Admissão" className="num">{dataBr(c.dataAdmissao)}</td>
                <td data-rotulo="Situação">
                  <span className="selos">
                    {c.dataDesligamento ? <span className="selo">Desligado em {dataBr(c.dataDesligamento)}</span> : <span className="selo sucesso">Ativo</span>}
                    {c.facial && <Dica conteudo="Rosto cadastrado" detalhe="Entra no computador autorizado pelo reconhecimento facial"><span className="selo">Rosto</span></Dica>}
                    {rh && !c.dataDesligamento && !c.temCpf && <Dica conteudo="Falta o CPF" detalhe="A Portaria 671 exige o CPF no comprovante e no AFD. Informe na página da pessoa."><span className="selo alerta">Sem CPF</span></Dica>}
                    {c.pontoCelular && <Dica conteudo="Ponto pelo celular" detalhe={`Liberado pelo RH${c.areaNome ? `, área ${c.areaNome}` : ''}`}><span className="selo">Celular</span></Dica>}
                    {c.perfil === 'RH' && <Dica conteudo="Perfil RH" detalhe="Vê e administra todos os colaboradores da empresa"><span className="selo marca">RH</span></Dica>}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtrados.length === 0 && <Vazio icone={<IconePessoas />}>{consulta.isLoading ? 'Carregando…' : 'Ninguém encontrado.'}</Vazio>}
      </div>

      {importando && <ImportarPlanilha aoFechar={() => setImportando(false)} />}
      {novoAberto && <NovoColaborador aoFechar={() => setNovoAberto(false)} aoCriar={(id) => navegar(`/colaboradores/${id}`)} />}
    </div>
  );
}

function NovoColaborador({ aoFechar, aoCriar }: { aoFechar: () => void; aoCriar: (id: string) => void }) {
  const consultas = useQueryClient();
  const [dados, setDados] = useState({ nome: '', email: '', matricula: '', cargo: '', dataAdmissao: '', perfil: 'COLABORADOR' as Perfil, entradaPrevista: '', senha: '', cpf: '', escala: 'PADRAO_8H_5X2' as Escala, inicioCiclo: '' });
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const campo = (nome: keyof typeof dados) => ({ value: dados[nome], onChange: (e: { target: { value: string } }) => setDados({ ...dados, [nome]: e.target.value }) });
  const escala = ESCALAS[dados.escala];
  const cpfDigitos = dados.cpf.replace(/\D/g, '');
  const valido = dados.nome && dados.email && dados.matricula && dados.dataAdmissao && (!dados.senha || dados.senha.length >= 10)
    && (!cpfDigitos || cpfDigitos.length === 11) && (!escala.porCiclo || dados.inicioCiclo);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro('');
    try {
      const c = await api.criarColaborador({
        nome: dados.nome.trim(), email: dados.email.trim(), matricula: dados.matricula.trim(), cargo: dados.cargo.trim() || undefined,
        dataAdmissao: dados.dataAdmissao, perfil: dados.perfil, entradaPrevista: dados.entradaPrevista || undefined, senha: dados.senha || undefined,
        cpf: cpfDigitos || undefined, escala: dados.escala, inicioCiclo: escala.porCiclo ? dados.inicioCiclo : undefined,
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
          <div><h2 id="titulo-novo">Novo colaborador</h2><p>Depois, na página dele, autorize o computador e gere o código de primeiro acesso.</p></div>
          <Dica conteudo="Fechar" rotulo lado="esquerda"><button type="button" className="botao-icone" aria-label="Fechar" onClick={aoFechar}><IconeX /></button></Dica>
        </div>
        <div className="grade-form">
          <label>Nome completo<input {...campo('nome')} required autoFocus /></label>
          <label>E-mail<input type="email" {...campo('email')} required /></label>
          <label>Matrícula<input {...campo('matricula')} required /></label>
          <label>Cargo<input {...campo('cargo')} /></label>
          <CampoData rotulo="Admissão" valor={dados.dataAdmissao} aoMudar={(d) => setDados({ ...dados, dataAdmissao: d })} obrigatorio />
          <Seletor rotulo="Perfil" valor={dados.perfil} aoMudar={(perfil) => setDados({ ...dados, perfil })} opcoes={[
            { valor: 'COLABORADOR', rotulo: 'Colaborador', detalhe: 'Vê só o próprio ponto', icone: <IconePessoas /> },
            { valor: 'GESTOR', rotulo: 'Gestor', detalhe: 'Aprova os pedidos da própria equipe', icone: <IconeEstrela /> },
            { valor: 'RH', rotulo: 'RH', detalhe: 'Administra a empresa toda', icone: <IconeEscudo /> },
          ]} />
          <label>CPF<input {...campo('cpf')} inputMode="numeric" autoComplete="off" placeholder="000.000.000-00" maxLength={14} /><span className="ajuda">Exigido no comprovante e no AFD (Portaria 671). Também serve para entrar.</span></label>
          <Seletor rotulo="Escala" valor={dados.escala} aoMudar={(e) => setDados({ ...dados, escala: e })} opcoes={OPCOES_ESCALA} />
          {escala.porCiclo && <CampoData rotulo="Primeiro plantão do ciclo" valor={dados.inicioCiclo} aoMudar={(d) => setDados({ ...dados, inicioCiclo: d })} obrigatorio />}
          <CampoHora rotulo="Entrada prevista" valor={dados.entradaPrevista} aoMudar={(h) => setDados({ ...dados, entradaPrevista: h })}
            ajuda={`Opcional. Sem ela, vale a da escala${escala.noturna ? ' (22h)' : ''}.`} />
          <label>Senha do sistema<input type="password" {...campo('senha')} autoComplete="new-password" minLength={10} /><span className="ajuda">Opcional, mín. 10 caracteres.</span></label>
        </div>
        <Mensagem tipo="info">Escala: <strong>{escala.curto}</strong>. {escala.detalhe}. Dá para trocar depois, a partir de uma data, sem mudar os meses anteriores.</Mensagem>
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
