import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { Avatar, Mensagem, Vazio, useTitulo } from '../componentes/comuns';
import { CartaoAusencia, FormAusencia } from '../componentes/Ausencias';
import { IconeAjustes, IconeCheck, IconeMais, IconeMala, IconeMenos, IconeX } from '../componentes/icones';
import { api } from '../nucleo/api';
import { ROTULO_REGISTRO, dataHora, mensagemDeErro } from '../nucleo/formato';
import { useFuso, useSessao } from '../nucleo/sessao';
import { Ajuste, StatusAjuste, StatusAusencia } from '../nucleo/tipos';
import { Dica } from '../componentes/Dica';

const FILTROS: { valor: StatusAjuste; rotulo: string; vazio: string }[] = [
  { valor: 'PENDENTE', rotulo: 'Pendentes', vazio: 'Tudo em dia: nenhum pedido esperando decisão.' },
  { valor: 'APROVADO', rotulo: 'Aprovados', vazio: 'Nenhum ajuste aprovado.' },
  { valor: 'RECUSADO', rotulo: 'Recusados', vazio: 'Nenhum ajuste recusado.' },
];

/**
 * Solicitações da equipe: ajustes de ponto (RF12) e férias/atestados/abonos. O RH vê a empresa; o gestor, a
 * própria equipe (ADR 0016). Nada é apagado (ADR 0005).
 */
export function Ajustes() {
  useTitulo('Solicitações');
  const [aba, setAba] = useState<'ajustes' | 'ausencias'>('ajustes');
  const ausPendentes = useQuery({ queryKey: ['ausencias-equipe', 'PENDENTE'], queryFn: () => api.ausenciasEquipe('PENDENTE') });
  const ajPendentes = useQuery({ queryKey: ['ajustes', 'PENDENTE'], queryFn: () => api.ajustes('PENDENTE') });
  return (
    <div className="pagina">
      <div className="topo-pagina">
        <div>
          <h1>Solicitações</h1>
          <p>Pedidos da equipe que esperam sua decisão. Ninguém aprova o próprio pedido.</p>
        </div>
        <div className="segmentado abas-grandes" role="tablist" aria-label="Tipo de solicitação">
          <button type="button" role="tab" aria-selected={aba === 'ajustes'} onClick={() => setAba('ajustes')}>
            Ajustes de ponto{!!ajPendentes.data?.length && <span className="contagem">{ajPendentes.data.length}</span>}
          </button>
          <button type="button" role="tab" aria-selected={aba === 'ausencias'} onClick={() => setAba('ausencias')}>
            Férias e ausências{!!ausPendentes.data?.length && <span className="contagem">{ausPendentes.data.length}</span>}
          </button>
        </div>
      </div>
      {aba === 'ajustes' ? <AjustesPonto /> : <AusenciasEquipe />}
    </div>
  );
}

function AjustesPonto() {
  const fuso = useFuso();
  const consultas = useQueryClient();
  const [filtro, setFiltro] = useState<StatusAjuste>('PENDENTE');
  const [recusando, setRecusando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const ajustes = useQuery({ queryKey: ['ajustes', filtro], queryFn: () => api.ajustes(filtro) });
  const pendentes = useQuery({ queryKey: ['ajustes', 'PENDENTE'], queryFn: () => api.ajustes('PENDENTE') });
  const colaboradores = useQuery({ queryKey: ['colaboradores'], queryFn: api.colaboradores });
  const nomes = new Map((colaboradores.data ?? []).map((c) => [c.id, c.nome]));

  async function decidir(a: Ajuste, aprovado: boolean) {
    setOcupado(a.id);
    setErro('');
    try {
      await api.decidirAjuste(a.id, aprovado, aprovado ? undefined : motivo.trim());
      setRecusando(null);
      setMotivo('');
      await consultas.invalidateQueries({ queryKey: ['ajustes'] });
      await consultas.invalidateQueries({ queryKey: ['espelho'] });
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setOcupado(null);
    }
  }

  const lista = ajustes.data ?? [];
  return (
    <div className="empilhar">
      <div className="linha entre barra-filtros">
        <p className="suave">Incluir uma marcação esquecida ou desconsiderar uma errada. A marcação original fica guardada.</p>
        <div className="segmentado" role="tablist" aria-label="Situação dos pedidos">
          {FILTROS.map((f) => (
            <button key={f.valor} type="button" role="tab" aria-selected={filtro === f.valor} onClick={() => setFiltro(f.valor)}>
              {f.rotulo}{f.valor === 'PENDENTE' && !!pendentes.data?.length && <span className="contagem">{pendentes.data.length}</span>}
            </button>
          ))}
        </div>
      </div>
      {(erro || ajustes.error) && <Mensagem tipo="erro">{erro || mensagemDeErro(ajustes.error)}</Mensagem>}

      <div className="ajustes">
        {lista.map((a) => {
          const nome = nomes.get(a.colaboradorId) ?? 'Colaborador';
          const inclusao = a.tipo === 'INCLUSAO';
          return (
            <article key={a.id} className="cartao ajuste">
              <Link to={`/colaboradores/${a.colaboradorId}`} className="pessoa-celula link-limpo">
                <Avatar nome={nome} />
                <div><strong>{nome}</strong><span>pediu em {dataHora(a.solicitadoEm, fuso)}</span></div>
              </Link>
              <div className="ajuste-pedido">
                <span className={`ajuste-icone ${inclusao ? 'inclusao' : 'desconsideracao'}`}>{inclusao ? <IconeMais /> : <IconeMenos />}</span>
                <div className="empilhar ajuste-texto">
                  <strong>{inclusao
                    ? `Incluir ${ROTULO_REGISTRO[a.novoTipo!].toLowerCase()} em ${dataHora(a.novoMomento, fuso)}`
                    : `Desconsiderar ${a.registroTipo ? ROTULO_REGISTRO[a.registroTipo].toLowerCase() : 'marcação'} de ${dataHora(a.registroMomento, fuso)}`}</strong>
                  <blockquote>{a.justificativa}</blockquote>
                </div>
              </div>
              <div className="ajuste-acoes">
                {a.status === 'PENDENTE' ? (recusando === a.id ? (
                  <>
                    <input className="motivo" placeholder="Motivo da recusa" aria-label="Motivo da recusa" value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus />
                    <button type="button" className="botao perigo pequeno" disabled={ocupado === a.id} onClick={() => void decidir(a, false)}>Recusar</button>
                    <button type="button" className="botao fantasma pequeno" onClick={() => setRecusando(null)}>Cancelar</button>
                  </>
                ) : (
                  <>
                    <Dica conteudo="Recusar o pedido" detalhe={`Você escreve o motivo; ${nome.split(' ')[0]} vê a resposta em "Meu ponto".`}>
                      <button type="button" className="botao fantasma pequeno" disabled={ocupado === a.id} onClick={() => { setRecusando(a.id); setMotivo(''); }}><IconeX />Recusar</button>
                    </Dica>
                    <Dica conteudo="Aprovar o pedido" detalhe={inclusao ? 'A marcação entra no espelho como "incluída pelo RH".' : 'A marcação sai do cálculo, mas continua guardada.'}>
                      <button type="button" className="botao primario pequeno" disabled={ocupado === a.id} onClick={() => void decidir(a, true)}><IconeCheck />Aprovar</button>
                    </Dica>
                  </>
                )) : (
                  <div className="empilhar texto-direita">
                    <span className={`selo ${a.status === 'APROVADO' ? 'sucesso' : 'perigo'}`}>{a.status === 'APROVADO' ? 'Aprovado' : 'Recusado'}</span>
                    <span className="nota">{dataHora(a.decididoEm, fuso)}{a.motivoDecisao && ` · ${a.motivoDecisao}`}</span>
                  </div>
                )}
              </div>
            </article>
          );
        })}
        {lista.length === 0 && (
          <div className="cartao"><Vazio icone={<IconeAjustes />}>{ajustes.isLoading ? 'Carregando…' : FILTROS.find((f) => f.valor === filtro)!.vazio}</Vazio></div>
        )}
      </div>
      <p className="nota">Inclusões aprovadas viram marcações de origem RH; desconsiderações só tiram a marcação do cálculo.</p>
    </div>
  );
}

const FILTROS_AUSENCIA: { valor: StatusAusencia; rotulo: string; vazio: string }[] = [
  { valor: 'PENDENTE', rotulo: 'Pendentes', vazio: 'Nenhum pedido de férias ou ausência esperando decisão.' },
  { valor: 'APROVADA', rotulo: 'Aprovadas', vazio: 'Nenhuma ausência aprovada.' },
  { valor: 'RECUSADA', rotulo: 'Recusadas', vazio: 'Nenhuma ausência recusada.' },
];

/** Férias, atestados, abonos e licenças da equipe: decidir pedidos e lançar já aprovado. */
function AusenciasEquipe() {
  const fuso = useFuso();
  const consultas = useQueryClient();
  const [filtro, setFiltro] = useState<StatusAusencia>('PENDENTE');
  const [lancando, setLancando] = useState(false);
  const [recusando, setRecusando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const lista = useQuery({ queryKey: ['ausencias-equipe', filtro], queryFn: () => api.ausenciasEquipe(filtro) });
  const colaboradores = useQuery({ queryKey: ['colaboradores'], queryFn: api.colaboradores });
  const sessao = useSessao();
  const nomes = new Map((colaboradores.data ?? []).map((c) => [c.id, c.nome]));
  const pessoas = (colaboradores.data ?? []).filter((c) => !c.dataDesligamento && c.id !== sessao?.colaboradorId);

  async function agir(acao: () => Promise<unknown>) {
    setErro('');
    try {
      await acao();
      setRecusando(null);
      setMotivo('');
      await consultas.invalidateQueries({ queryKey: ['ausencias-equipe'] });
      await consultas.invalidateQueries({ queryKey: ['espelho'] });
    } catch (e) {
      setErro(mensagemDeErro(e));
    }
  }

  const itens = lista.data ?? [];
  return (
    <div className="empilhar">
      <div className="linha entre barra-filtros">
        <div className="segmentado" role="tablist" aria-label="Situação das ausências">
          {FILTROS_AUSENCIA.map((f) => (
            <button key={f.valor} type="button" role="tab" aria-selected={filtro === f.valor} onClick={() => setFiltro(f.valor)}>{f.rotulo}</button>
          ))}
        </div>
        <button type="button" className="botao primario" onClick={() => setLancando(true)} disabled={!pessoas.length}><IconeMais />Lançar ausência</button>
      </div>
      {(erro || lista.error) && <Mensagem tipo="erro">{erro || mensagemDeErro(lista.error)}</Mensagem>}
      <div className="grade-ausencias">
        {itens.map((a) => {
          const nome = nomes.get(a.colaboradorId) ?? 'Colaborador';
          return (
            <CartaoAusencia key={a.id} a={a} fuso={fuso} nome={nome} acoes={a.status === 'PENDENTE' ? (recusando === a.id ? (
              <>
                <input className="motivo" placeholder="Motivo da recusa" aria-label="Motivo da recusa" value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus />
                <button type="button" className="botao perigo pequeno" onClick={() => void agir(() => api.decidirAusencia(a.id, false, motivo.trim()))}>Recusar</button>
                <button type="button" className="botao fantasma pequeno" onClick={() => setRecusando(null)}>Voltar</button>
              </>
            ) : (
              <>
                <button type="button" className="botao fantasma pequeno" onClick={() => { setRecusando(a.id); setMotivo(''); }}><IconeX />Recusar</button>
                <button type="button" className="botao primario pequeno" onClick={() => void agir(() => api.decidirAusencia(a.id, true))}><IconeCheck />Aprovar</button>
              </>
            )) : a.status === 'APROVADA' ? (
              <Dica conteudo="Cancelar esta ausência" detalhe="Os dias voltam a ter jornada prevista. Mês fechado precisa ser reaberto antes.">
                <button type="button" className="botao fantasma pequeno" onClick={() => void agir(() => api.cancelarAusenciaEquipe(a.id))}>Cancelar</button>
              </Dica>
            ) : undefined} />
          );
        })}
      </div>
      {itens.length === 0 && (
        <div className="cartao"><Vazio icone={<IconeMala />}>{lista.isLoading ? 'Carregando…' : FILTROS_AUSENCIA.find((f) => f.valor === filtro)!.vazio}</Vazio></div>
      )}
      {lancando && (
        <FormAusencia titulo="Lançar ausência" colaboradores={pessoas} aoFechar={() => setLancando(false)} aoEnviar={async (p, id) => {
          await api.lancarAusencia(id!, p);
          setLancando(false);
          setFiltro('APROVADA');
          await consultas.invalidateQueries({ queryKey: ['ausencias-equipe'] });
        }} />
      )}
    </div>
  );
}
