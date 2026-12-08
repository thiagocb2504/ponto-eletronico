import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Avatar, Mensagem, Vazio, useTitulo } from '../componentes/comuns';
import { IconeBusca, IconeComputador, IconePessoas } from '../componentes/icones';
import { api } from '../nucleo/api';
import { hora, mensagemDeErro } from '../nucleo/formato';
import { useFuso } from '../nucleo/sessao';
import { EstadoColaborador, StatusColaborador } from '../nucleo/tipos';
import { Dica } from '../componentes/Dica';

type Filtro = 'TODOS' | EstadoColaborador | 'OFFLINE';

const ESTADOS: { valor: Filtro; rotulo: string; ponto: string }[] = [
  { valor: 'TRABALHANDO', rotulo: 'Trabalhando', ponto: 'trabalhando' },
  { valor: 'EM_ALMOCO', rotulo: 'Em intervalo', ponto: 'almoco' },
  { valor: 'ENCERRADO', rotulo: 'Encerraram', ponto: 'encerrado' },
  { valor: 'SEM_REGISTRO_HOJE', rotulo: 'Sem registro', ponto: 'sem' },
];

const DESCRICAO: Record<EstadoColaborador, (h: string) => string> = {
  TRABALHANDO: (h) => `Trabalhando desde ${h}`,
  EM_ALMOCO: (h) => `Em intervalo desde ${h}`,
  ENCERRADO: (h) => `Encerrou às ${h}`,
  SEM_REGISTRO_HOJE: () => 'Sem registro hoje',
};
const SELO: Record<EstadoColaborador, string> = { TRABALHANDO: 'sucesso', EM_ALMOCO: 'violeta', ENCERRADO: '', SEM_REGISTRO_HOJE: 'alerta' };

/** RF07: quadro da equipe agora. Os contadores do topo são filtros. Atualiza sozinho a cada 30 s. */
export function Status() {
  useTitulo('Agora');
  const fuso = useFuso();
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('TODOS');
  const consulta = useQuery({ queryKey: ['status'], queryFn: api.status, refetchInterval: 30_000 });
  const lista = useMemo(() => consulta.data ?? [], [consulta.data]);

  const contagem = useMemo(() => {
    const c: Record<Filtro, number> = { TODOS: lista.length, TRABALHANDO: 0, EM_ALMOCO: 0, ENCERRADO: 0, SEM_REGISTRO_HOJE: 0, OFFLINE: 0 };
    lista.forEach((s) => { c[s.estado]++; if (!s.online) c.OFFLINE++; });
    return c;
  }, [lista]);

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return lista
      .filter((s) => filtro === 'TODOS' || (filtro === 'OFFLINE' ? !s.online : s.estado === filtro))
      .filter((s) => !termo || s.nome.toLowerCase().includes(termo) || s.matricula.includes(termo));
  }, [lista, filtro, busca]);

  const agora = new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, hour: '2-digit', minute: '2-digit' }).format(consulta.dataUpdatedAt || Date.now());
  const presentes = contagem.TRABALHANDO + contagem.EM_ALMOCO;

  return (
    <div className="pagina">
      <section className="heroi empilhar" aria-labelledby="titulo-agora">
        <div className="linha entre">
          <div>
            <span className="heroi-rotulo">Ao vivo · atualizado às {agora}</span>
            <h1 id="titulo-agora">{presentes} de {lista.length} pessoas na jornada agora</h1>
          </div>
          <div className="busca busca-heroi">
            <IconeBusca />
            <input type="search" placeholder="Buscar por nome ou matrícula" aria-label="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
        </div>
        <div className="filtros" role="group" aria-label="Filtrar por situação">
          <button type="button" className="filtro" aria-pressed={filtro === 'TODOS'} onClick={() => setFiltro('TODOS')}>
            <span className="filtro-num">{contagem.TODOS}</span><span className="filtro-rotulo">Todos</span>
          </button>
          {ESTADOS.map((e) => (
            <button key={e.valor} type="button" className="filtro" aria-pressed={filtro === e.valor} onClick={() => setFiltro(filtro === e.valor ? 'TODOS' : e.valor)}>
              <span className={`ponto-estado ${e.ponto}`} />
              <span className="filtro-num">{contagem[e.valor]}</span><span className="filtro-rotulo">{e.rotulo}</span>
            </button>
          ))}
          <Dica conteudo="Computador offline" detalhe="O sistema não está aberto no computador autorizado há mais de 3 minutos. Não impede o ponto: ele é enviado quando abrir." lado="baixo">
            <button type="button" className="filtro" aria-pressed={filtro === 'OFFLINE'} onClick={() => setFiltro(filtro === 'OFFLINE' ? 'TODOS' : 'OFFLINE')}>
              <IconeComputador /><span className="filtro-num">{contagem.OFFLINE}</span><span className="filtro-rotulo">Computador<br />offline</span>
            </button>
          </Dica>
        </div>
      </section>

      {consulta.error && <Mensagem tipo="erro">{mensagemDeErro(consulta.error)}</Mensagem>}

      <div className="pessoas" aria-live="polite">
        {visiveis.map((s) => <CartaoPessoa key={s.colaboradorId} s={s} fuso={fuso} />)}
        {consulta.isLoading && Array.from({ length: 6 }, (_, i) => <div key={i} className="esqueleto esqueleto-pessoa" />)}
      </div>
      {!consulta.isLoading && visiveis.length === 0 && (
        <div className="cartao"><Vazio icone={<IconePessoas />}>Ninguém nesta situação{busca && ' com essa busca'}.</Vazio></div>
      )}
    </div>
  );
}

function CartaoPessoa({ s, fuso }: { s: StatusColaborador; fuso: string }) {
  return (
    <Link to={`/colaboradores/${s.colaboradorId}`} className="pessoa">
      <div className="pessoa-topo">
        <Avatar nome={s.nome} />
        <div className="identidade"><strong>{s.nome}</strong><span>Matrícula {s.matricula}</span></div>
      </div>
      <span className={`selo ${SELO[s.estado]}`}>{DESCRICAO[s.estado](hora(s.ultimaMarcacao, fuso))}</span>
      <div className="pessoa-rodape">
        <Dica conteudo={s.online ? 'Sistema aberto no computador autorizado' : 'Sistema fechado no computador autorizado'}
          detalhe={s.ultimoHeartbeat ? `Último sinal às ${hora(s.ultimoHeartbeat, fuso)}` : 'Nenhum sinal hoje'}>
          <span className={`online${s.online ? ' sim' : ''}`}><i />{s.online ? 'Computador online' : 'Computador offline'}</span>
        </Dica>
        {!s.online && s.ultimoHeartbeat && <span>visto {hora(s.ultimoHeartbeat, fuso)}</span>}
      </div>
    </Link>
  );
}
