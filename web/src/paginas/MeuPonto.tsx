import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { Mensagem, Vazio, useTitulo } from '../componentes/comuns';
import { Espelho } from '../componentes/Espelho';
import { MeusFechamentos } from '../componentes/MeusFechamentos';
import { IconeAjustes, IconeCafe, IconeEntrar, IconeMais, IconeMenos, IconeSair, IconeX } from '../componentes/icones';
import { Seletor } from '../componentes/Seletor';
import { api } from '../nucleo/api';
import { ROTULO_REGISTRO, dataHora, hoje, inicioDoMes, mensagemDeErro, paraInstante } from '../nucleo/formato';
import { AtividadeDoPeriodo } from '../componentes/atividade';
import { MeusProjetos } from '../componentes/NaJornada';
import { useFuso } from '../nucleo/sessao';
import { Registro, TipoRegistro } from '../nucleo/tipos';
import { Dica } from '../componentes/Dica';
import { CampoData, CampoHora } from '../componentes/CamposDataHora';

type Pedido = { tipo: 'incluir'; data: string } | { tipo: 'desconsiderar'; registro: Registro };
const TIPOS: TipoRegistro[] = ['ENTRADA', 'ALMOCO_INICIO', 'ALMOCO_FIM', 'SAIDA'];
const SITUACAO = { PENDENTE: ['Aguardando RH', 'alerta'], APROVADO: ['Aprovado', 'sucesso'], RECUSADO: ['Recusado', 'perigo'] } as const;

/** O colaborador vê o próprio mês (RF04) e pede ajustes (RF06). O ponto é batido em /ponto. */
export function MeuPonto() {
  useTitulo('Meu ponto');
  const fuso = useFuso();
  const consultas = useQueryClient();
  const [versao, setVersao] = useState(0);
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const ajustes = useQuery({ queryKey: ['meus-ajustes', versao], queryFn: api.meusAjustes });

  return (
    <div className="pagina">
      <div className="topo-pagina">
        <div>
          <h1>Meu ponto</h1>
          <p>Seu mês num relance. Esqueceu ou errou uma marcação? Clique no horário para pedir que seja desconsiderado, ou em "Incluir" no dia.</p>
        </div>
      </div>

      <MeusFechamentos />

      <Espelho permiteAjuste versao={versao} aoIncluir={(data) => setPedido({ tipo: 'incluir', data })}
        aoDesconsiderar={(registro) => setPedido({ tipo: 'desconsiderar', registro })} />

      <section className="cartao" aria-labelledby="titulo-pedidos">
        <div className="cartao-cabecalho"><div><h2 id="titulo-pedidos">Meus pedidos de ajuste</h2><p>O RH decide; você acompanha aqui.</p></div></div>
        <div className="cartao-corpo ajustes">
          {(ajustes.data ?? []).map((a) => (
            <div key={a.id} className="linha entre pedido">
              <div className="ajuste-pedido">
                <span className={`ajuste-icone ${a.tipo === 'INCLUSAO' ? 'inclusao' : 'desconsideracao'}`}>{a.tipo === 'INCLUSAO' ? <IconeMais /> : <IconeMenos />}</span>
                <div>
                  <strong>{a.tipo === 'INCLUSAO' ? `Incluir ${ROTULO_REGISTRO[a.novoTipo!].toLowerCase()} · ${dataHora(a.novoMomento, fuso)}` : 'Desconsiderar marcação'}</strong>
                  <div className="nota">“{a.justificativa}” · pedido em {dataHora(a.solicitadoEm, fuso)}</div>
                  {a.motivoDecisao && <div className="nota">RH: {a.motivoDecisao}</div>}
                </div>
              </div>
              <span className={`selo ${SITUACAO[a.status][1]}`}>{SITUACAO[a.status][0]}</span>
            </div>
          ))}
          {!ajustes.data?.length && <Vazio icone={<IconeAjustes />}>Nenhum pedido até agora.</Vazio>}
        </div>
      </section>

      <MeusProjetos de={inicioDoMes(hoje(fuso))} ate={hoje(fuso)} />
      <AtividadeDoPeriodo fuso={fuso} />

      {pedido && (
        <PedidoAjuste pedido={pedido} fuso={fuso} aoFechar={() => setPedido(null)} aoEnviar={async () => {
          setPedido(null);
          setVersao((v) => v + 1);
          await consultas.invalidateQueries({ queryKey: ['espelho'] });
        }} />
      )}
    </div>
  );
}

function PedidoAjuste({ pedido, fuso, aoFechar, aoEnviar }: { pedido: Pedido; fuso: string; aoFechar: () => void; aoEnviar: () => void }) {
  const [tipo, setTipo] = useState<TipoRegistro>('SAIDA');
  const [data, setData] = useState(pedido.tipo === 'incluir' ? pedido.data : '');
  const [horario, setHorario] = useState('');
  const [justificativa, setJustificativa] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (pedido.tipo === 'incluir' && (!data || !horario)) {
      setErro('Informe o dia e o horário.');
      return;
    }
    setEnviando(true);
    try {
      if (pedido.tipo === 'incluir') await api.pedirInclusao(tipo, paraInstante(data, horario, fuso), justificativa.trim());
      else await api.pedirDesconsideracao(pedido.registro.id, justificativa.trim());
      aoEnviar();
    } catch (er) {
      setErro(mensagemDeErro(er));
      setEnviando(false);
    }
  }

  return (
    <div className="sobreposicao" onClick={aoFechar} role="presentation">
      <form className="gaveta" onSubmit={enviar} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="titulo-pedido">
        <div className="gaveta-cabecalho">
          <div>
            <h2 id="titulo-pedido">{pedido.tipo === 'incluir' ? 'Incluir marcação' : 'Desconsiderar marcação'}</h2>
            <p>{pedido.tipo === 'incluir' ? 'Para quando você esqueceu de registrar.' : 'Para quando a marcação saiu errada (clique duplo, botão errado).'}</p>
          </div>
          <Dica conteudo="Fechar" rotulo lado="esquerda"><button type="button" className="botao-icone" aria-label="Fechar" onClick={aoFechar}><IconeX /></button></Dica>
        </div>
        {pedido.tipo === 'incluir' ? (
          <div className="grade-form">
            <Seletor rotulo="Marcação" valor={tipo} aoMudar={setTipo}
              opcoes={TIPOS.map((t) => ({ valor: t, rotulo: ROTULO_REGISTRO[t], icone: t === 'ENTRADA' || t === 'ALMOCO_FIM' ? <IconeEntrar /> : t === 'ALMOCO_INICIO' ? <IconeCafe /> : <IconeSair /> }))} />
            <CampoData rotulo="Dia" valor={data} aoMudar={setData} max={hoje(fuso)} obrigatorio />
            <CampoHora rotulo="Horário" valor={horario} aoMudar={setHorario} obrigatorio />
          </div>
        ) : (
          <Mensagem tipo="info">{ROTULO_REGISTRO[pedido.registro.tipo]} de <strong>{dataHora(pedido.registro.momento, fuso)}</strong>. Ela continua guardada,
            mas deixa de contar no cálculo se o RH aprovar.</Mensagem>
        )}
        <label>Justificativa
          <textarea value={justificativa} onChange={(e) => setJustificativa(e.target.value)} maxLength={500}
            placeholder="Ex.: esqueci de registrar a saída; saí às 17h depois da reunião." />
          <span className="ajuda">{justificativa.length}/500</span>
        </label>
        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
        <div className="gaveta-rodape">
          <button type="button" className="botao fantasma" onClick={aoFechar}>Cancelar</button>
          <button type="submit" className="botao primario" disabled={!justificativa.trim() || enviando}>{enviando ? 'Enviando…' : 'Enviar ao RH'}</button>
        </div>
      </form>
    </div>
  );
}
