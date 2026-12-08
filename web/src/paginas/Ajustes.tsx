import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { Avatar, Mensagem, Vazio, useTitulo } from '../componentes/comuns';
import { IconeAjustes, IconeCheck, IconeMais, IconeMenos, IconeX } from '../componentes/icones';
import { api } from '../nucleo/api';
import { ROTULO_REGISTRO, dataHora, mensagemDeErro } from '../nucleo/formato';
import { useFuso } from '../nucleo/sessao';
import { Ajuste, StatusAjuste } from '../nucleo/tipos';
import { Dica } from '../componentes/Dica';

const FILTROS: { valor: StatusAjuste; rotulo: string; vazio: string }[] = [
  { valor: 'PENDENTE', rotulo: 'Pendentes', vazio: 'Tudo em dia: nenhum pedido esperando decisão.' },
  { valor: 'APROVADO', rotulo: 'Aprovados', vazio: 'Nenhum ajuste aprovado.' },
  { valor: 'RECUSADO', rotulo: 'Recusados', vazio: 'Nenhum ajuste recusado.' },
];

/** RF12: o RH aprova ou recusa os pedidos de ajuste. Nada é apagado (ADR 0005). */
export function Ajustes() {
  useTitulo('Ajustes');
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
    <div className="pagina">
      <div className="topo-pagina">
        <div>
          <h1>Ajustes de ponto</h1>
          <p>Pedidos para incluir uma marcação esquecida ou desconsiderar uma errada. Nada é apagado: a marcação original fica guardada.</p>
        </div>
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
      <p className="nota">Ninguém aprova o próprio pedido. Inclusões aprovadas viram marcações de origem RH; desconsiderações só tiram a marcação do cálculo.</p>
    </div>
  );
}
