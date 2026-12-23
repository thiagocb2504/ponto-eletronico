import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Mensagem, Vazio, useTitulo } from '../componentes/comuns';
import { IconeBusca, IconeEscudo } from '../componentes/icones';
import { api } from '../nucleo/api';
import { dataHora, hoje, mensagemDeErro, somarDias } from '../nucleo/formato';
import { useFuso } from '../nucleo/sessao';
import { Dica } from '../componentes/Dica';
import { CampoData } from '../componentes/CamposDataHora';

const LIMITE = 1000;
const SIGNIFICADO: Record<number, string> = {
  200: 'Deu certo', 201: 'Criado', 204: 'Feito (sem conteúdo de volta)', 400: 'Pedido mal formado', 401: 'Não autenticado ou senha errada',
  403: 'Sem permissão para isso', 404: 'Não encontrado', 409: 'Conflito com dado existente', 422: 'Recusado por regra de negócio',
  429: 'Muitas tentativas: bloqueado por 15 min', 500: 'Erro no servidor',
};
const classeStatus = (s = 0) => (s >= 500 ? 'perigo' : s === 401 || s === 403 || s === 429 ? 'alerta' : s < 400 ? 'sucesso' : '');
const classeMetodo = (m: string) => (m === 'GET' ? '' : m === 'DELETE' ? 'perigo' : 'marca');

/** RF13: log de auditoria de todos os acessos à API (somente leitura; o banco impede alteração). */
export function Auditoria() {
  useTitulo('Auditoria');
  const fuso = useFuso();
  const [ate, setAte] = useState(() => hoje(fuso));
  const [de, setDe] = useState(() => somarDias(hoje(fuso), -6));
  const [busca, setBusca] = useState('');
  const consulta = useQuery({ queryKey: ['auditoria', de, ate], queryFn: () => api.auditoria(de, ate, LIMITE) });
  const entradas = useMemo(() => consulta.data ?? [], [consulta.data]);
  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return !termo ? entradas : entradas.filter((e) =>
      [e.acao, e.alvo ?? '', e.usuarioNome ?? '', e.ip ?? '', String(e.status ?? '')].some((v) => v.toLowerCase().includes(termo)));
  }, [entradas, busca]);
  const negados = entradas.filter((e) => e.status === 401 || e.status === 403 || e.status === 429).length;

  return (
    <div className="pagina">
      <div className="topo-pagina">
        <div>
          <h1>Auditoria</h1>
          <p>Quem acessou o quê, quando e de onde. Somente leitura: o banco impede alteração. Não guarda o conteúdo das requisições.</p>
        </div>
      </div>
      <div className="kpis">
        <div className="kpi"><div className="kpi-rotulo">Acessos no período</div><div className="kpi-valor">{entradas.length}{entradas.length >= LIMITE && '+'}</div></div>
        <div className="kpi"><div className="kpi-rotulo">Pessoas diferentes</div><div className="kpi-valor">{new Set(entradas.map((e) => e.usuarioId).filter(Boolean)).size}</div></div>
        <div className="kpi"><div className="kpi-rotulo">Negados (401/403/429)</div><div className="kpi-valor">{negados}</div></div>
      </div>
      <div className="barra-ferramentas">
        <div className="busca"><IconeBusca /><input type="search" placeholder="Filtrar por pessoa, ação, IP ou status" aria-label="Filtrar" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
        <div className="linha">
          <CampoData rotulo="De" valor={de} aoMudar={(d) => d && setDe(d)} max={ate} obrigatorio />
          <CampoData rotulo="Até" valor={ate} aoMudar={(d) => d && setAte(d)} min={de} inicioIntervalo={de} obrigatorio />
        </div>
      </div>
      {consulta.error && <Mensagem tipo="erro">{mensagemDeErro(consulta.error)}</Mensagem>}
      <div className="cartao">
        <table className="tabela responsiva tres-colunas">
          <thead><tr><th>Quando</th><th>Pessoa</th><th>Ação</th><th>Resultado</th><th>IP</th></tr></thead>
          <tbody>
            {filtradas.map((e) => {
              const [metodo, ...resto] = e.acao.split(' ');
              return (
                <tr key={e.id}>
                  <td className="principal-celula num">{dataHora(e.momento, fuso)}</td>
                  <td data-rotulo="Pessoa">{e.usuarioNome ?? (e.usuarioId ? 'Usuário removido' : <span className="suave">Não autenticado</span>)}</td>
                  <td data-rotulo="Ação" className="largura-total"><span className="linha acao-audit">
                    <Dica conteudo={metodo === 'GET' ? 'Consulta' : 'Alteração'} detalhe={metodo === 'GET' ? 'Só leu dados' : 'Criou, mudou ou enviou dados'}><span className={`selo ${classeMetodo(metodo ?? '')}`}>{metodo}</span></Dica>
                    <span className="mono">{resto.join(' ')}</span></span></td>
                  <td data-rotulo="Resultado"><Dica conteudo={SIGNIFICADO[e.status ?? 0] ?? `Código ${e.status}`}><span className={`selo ${classeStatus(e.status)}`}>{e.status}</span></Dica></td>
                  <td data-rotulo="IP" className="mono">{e.ip}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtradas.length === 0 && <Vazio icone={<IconeEscudo />}>{consulta.isLoading ? 'Carregando…' : 'Nenhum acesso no período.'}</Vazio>}
      </div>
      {entradas.length >= LIMITE && <p className="nota">Mostrando os {LIMITE} acessos mais recentes. Diminua o período para ver os anteriores.</p>}
    </div>
  );
}
