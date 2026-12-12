import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { BuscaPessoas } from '../componentes/BuscaPessoas';
import { Avatar, Mensagem, Vazio, useTitulo } from '../componentes/comuns';
import { IconeAlerta, IconeComputador, IconeDireita, IconeInfo, IconeRelogio, IconeX, IconePessoas, IconeSino, IconeLocal } from '../componentes/icones';
import { api } from '../nucleo/api';
import { OCORRENCIAS, diaCurto, hoje, hora, mensagemDeErro, somarDias } from '../nucleo/formato';
import { ehRh, useFuso, useSessao } from '../nucleo/sessao';
import { usePrimeirosPassos } from './PrimeirosPassos';
import { EstadoColaborador, Pendencia, StatusColaborador } from '../nucleo/tipos';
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
/** Enquanto a implantação não termina, um lembrete discreto no topo do quadro (some quando tudo estiver feito). */
function AvisoImplantacao() {
  const etapas = usePrimeirosPassos();
  const lista = (etapas.data ?? []).filter((e) => typeof e?.titulo === 'string');
  const faltam = lista.filter((e) => !e.feita);
  if (lista.length === 0 || faltam.length === 0) return null;
  return (
    <Link to="/primeiros-passos" className="aviso-implantacao">
      <IconeInfo /><span><strong>Primeiros passos:</strong> faltam {faltam.length} de {lista.length}. Próximo: {faltam[0]!.titulo.toLowerCase()}.</span><IconeDireita />
    </Link>
  );
}

export function Status() {
  useTitulo('Agora');
  const rh = ehRh(useSessao());
  const fuso = useFuso();
  const [busca, setBusca] = useState('');
  const navegar = useNavigate();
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
      {rh && <AvisoImplantacao />}
      <section className="heroi empilhar" aria-labelledby="titulo-agora">
        <div className="linha entre">
          <div>
            <span className="heroi-rotulo">Ao vivo · atualizado às {agora}</span>
            <h1 id="titulo-agora">{presentes} de {lista.length} pessoas na jornada agora</h1>
          </div>
          <BuscaPessoas variante="heroi" valor={busca} aoMudar={setBusca} aoEscolher={(p) => navegar(`/colaboradores/${p.id}`)}
            pessoas={lista.map((s) => ({
              id: s.colaboradorId, nome: s.nome, matricula: s.matricula,
              situacao: ESTADOS.find((e) => e.valor === s.estado)?.ponto,
              detalhe: DESCRICAO[s.estado](s.ultimaMarcacao ? hora(s.ultimaMarcacao, fuso) : ''),
            }))} />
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

      <PainelPendencias />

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

type EstadoDiaEquipe = 'ok' | 'sem-entrada' | 'incompleto' | 'falta' | 'fora';
const DIAS_FAIXA = 8;
const ROTULO_DIA: Record<EstadoDiaEquipe, string> = {
  ok: 'Sem pendência', 'sem-entrada': 'Sem entrada até agora', incompleto: 'Marcação faltando', falta: 'Falta',
  fora: 'Celular fora da área',
};
const GRAVIDADE: Record<EstadoDiaEquipe, number> = { incompleto: 4, falta: 3, fora: 2, 'sem-entrada': 1, ok: 0 };
type Filtro7 = 'todas' | 'sem-entrada' | 'incompleto' | 'falta' | 'fora';

function estadoDaPendencia(p: Pendencia): EstadoDiaEquipe {
  return p.tipo === 'SEM_ENTRADA_HOJE' ? 'sem-entrada' : p.tipo === 'DIA_INCOMPLETO' ? 'incompleto'
    : p.tipo === 'FORA_DA_AREA' ? 'fora' : 'falta';
}

function IconeDia({ estado }: { estado: EstadoDiaEquipe }) {
  return estado === 'incompleto' ? <IconeX /> : estado === 'falta' ? <IconeAlerta /> : estado === 'sem-entrada' ? <IconeRelogio />
    : estado === 'fora' ? <IconeLocal /> : <i className="ponto-ok" />;
}

/**
 * Lembretes para o RH e o gestor, como tabela: cada pessoa com uma faixa dos últimos 8 dias (o mesmo eixo para
 * todos, então dá para comparar), com ícone e texto em cada dia (cor nunca é a única pista). Os números do topo
 * filtram. Só sugere: nada bloqueia o ponto.
 */
function PainelPendencias() {
  const fuso = useFuso();
  const consulta = useQuery({ queryKey: ['pendencias'], queryFn: api.pendencias, refetchInterval: 120_000 });
  const [filtro, setFiltro] = useState<Filtro7>('todas');
  const [todas, setTodas] = useState(false);
  const lista = consulta.data ?? [];
  const hojeData = hoje(fuso);
  const dias = Array.from({ length: DIAS_FAIXA }, (_, i) => somarDias(hojeData, i - DIAS_FAIXA + 1));

  const pessoas = useMemo(() => {
    const mapa = new Map<string, { id: string; nome: string; porDia: Map<string, Pendencia>; pior: number; total: number }>();
    for (const p of lista) {
      const item = mapa.get(p.colaboradorId) ?? { id: p.colaboradorId, nome: p.nome, porDia: new Map(), pior: 0, total: 0 };
      const atual = item.porDia.get(p.data);
      if (!atual || GRAVIDADE[estadoDaPendencia(p)] > GRAVIDADE[estadoDaPendencia(atual)]) item.porDia.set(p.data, p);
      item.pior = Math.max(item.pior, GRAVIDADE[estadoDaPendencia(p)]);
      item.total++;
      mapa.set(p.colaboradorId, item);
    }
    return [...mapa.values()].sort((a, b) => b.pior - a.pior || b.total - a.total || a.nome.localeCompare(b.nome));
  }, [lista]);
  if (!consulta.data) return null;

  const conta = (e: EstadoDiaEquipe) => lista.filter((p) => estadoDaPendencia(p) === e).length;
  const filtradas = pessoas.filter((x) => filtro === 'todas' || [...x.porDia.values()].some((p) => estadoDaPendencia(p) === filtro));
  const visiveis = todas ? filtradas : filtradas.slice(0, 6);
  const resumo: { chave: Filtro7; rotulo: string; n: number }[] = [
    { chave: 'sem-entrada', rotulo: 'sem entrada hoje', n: conta('sem-entrada') },
    { chave: 'incompleto', rotulo: 'dias com marcação faltando', n: conta('incompleto') },
    { chave: 'falta', rotulo: 'faltas', n: conta('falta') },
    ...(conta('fora') ? [{ chave: 'fora' as const, rotulo: 'marcações fora da área', n: conta('fora') }] : []),
  ];

  return (
    <section className="cartao pendencias" aria-labelledby="titulo-pendencias">
      <div className="cartao-cabecalho">
        <div className="linha"><span className="pin-icone sino"><IconeSino /></span>
          <div><h2 id="titulo-pendencias">Lembretes da equipe</h2>
            <p>{lista.length ? `${pessoas.length} ${pessoas.length === 1 ? 'pessoa' : 'pessoas'} com algo para resolver nos últimos ${DIAS_FAIXA} dias.` : `Nada pendente nos últimos ${DIAS_FAIXA} dias.`}</p></div>
        </div>
        {lista.length > 0 && (
          <div className="resumo-pendencias" role="group" aria-label="Filtrar lembretes">
            {resumo.map((r) => (
              <button key={r.chave} type="button" className={`resumo-pend ${r.chave}`} aria-pressed={filtro === r.chave}
                onClick={() => setFiltro(filtro === r.chave ? 'todas' : r.chave)}>
                <span className="resumo-icone"><IconeDia estado={r.chave as EstadoDiaEquipe} /></span><strong>{r.n}</strong><span>{r.rotulo}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {lista.length > 0 && (
        <div className="tabela-rolagem">
          <table className="tabela tabela-pendencias">
            <thead>
              <tr>
                <th scope="col">Pessoa</th>
                {dias.map((d) => (
                  <th key={d} scope="col" className={`col-dia${d === hojeData ? ' hoje' : ''}`}>
                    <span>{diaCurto(d).slice(0, 3)}</span><strong>{d === hojeData ? 'hoje' : d.slice(8)}</strong>
                  </th>
                ))}
                <th scope="col" className="texto-direita">Pendências</th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((x) => (
                <tr key={x.id}>
                  <th scope="row">
                    <Link to={`/colaboradores/${x.id}`} className="pessoa-celula link-limpo"><Avatar nome={x.nome} /><strong>{x.nome}</strong></Link>
                  </th>
                  {dias.map((d) => {
                    const p = x.porDia.get(d);
                    const estado: EstadoDiaEquipe = p ? estadoDaPendencia(p) : 'ok';
                    const detalhe = p?.tipo === 'DIA_INCOMPLETO' ? p.ocorrencias.map((o) => OCORRENCIAS[o].rotulo).join(', ') : p?.detalhe;
                    return (
                      <td key={d} className="col-dia">
                        <Dica conteudo={`${diaCurto(d)} · ${ROTULO_DIA[estado]}`} detalhe={detalhe}>
                          <span className={`dia-equipe ${estado}${d === hojeData ? ' hoje' : ''}`} role="img" aria-label={`${diaCurto(d)}: ${ROTULO_DIA[estado]}${detalhe ? ` (${detalhe})` : ''}`}>
                            <IconeDia estado={estado} />
                          </span>
                        </Dica>
                      </td>
                    );
                  })}
                  <td className="texto-direita"><span className={`contador-pend gravidade-${x.pior}`}>{x.total}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {lista.length > 0 && (
        <div className="rodape-pendencias">
          <div className="legenda">
            {(['incompleto', 'falta', 'fora', 'sem-entrada', 'ok'] as EstadoDiaEquipe[]).map((e) => (
              <span key={e}><span className={`dia-equipe mini ${e}`}><IconeDia estado={e} /></span>{ROTULO_DIA[e]}</span>
            ))}
          </div>
          {filtradas.length > 6 && (
            <button type="button" className="botao fantasma pequeno" onClick={() => setTodas(!todas)}>
              {todas ? 'Mostrar menos' : `Ver as ${filtradas.length} pessoas`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
