import { FormEvent, ReactNode, useState } from 'react';
import { ROTULO_AUSENCIA, ROTULO_STATUS_AUSENCIA, dataHora, diasEntre, horas, mensagemDeErro, periodo } from '../nucleo/formato';
import { Ausencia, Colaborador, PedidoAusencia, TipoAusencia } from '../nucleo/tipos';
import { Avatar, Mensagem } from './comuns';
import { Seletor } from './Seletor';
import { Dica } from './Dica';
import { IconeCalendario, IconeCoracao, IconeMala, IconeRelogio, IconeEscudoLgpd, IconeX } from './icones';
import { CampoData, CampoHora } from './CamposDataHora';

export const ICONE_AUSENCIA: Record<TipoAusencia, () => ReactNode> = {
  FERIAS: IconeMala, ATESTADO: IconeCoracao, ABONO: IconeRelogio, LICENCA: IconeCalendario,
};

const AJUDA: Record<TipoAusencia, string> = {
  FERIAS: 'Período combinado com o RH. Os dias saem da jornada prevista e não contam como falta.',
  ATESTADO: 'Entregue o atestado em papel ao RH. Aqui vai só o período: não informe CID nem doença.',
  ABONO: 'Para uma saída de algumas horas (consulta, exame, doação de sangue) ou um dia inteiro.',
  LICENCA: 'Maternidade, paternidade, casamento, falecimento na família e outras previstas em lei.',
};

const MOTIVO_EXEMPLO: Record<TipoAusencia, string> = {
  FERIAS: 'Ex.: férias de fim de ano combinadas com a liderança.',
  ATESTADO: 'Ex.: atestado médico de 2 dias.',
  ABONO: 'Ex.: consulta médica às 15h.',
  LICENCA: 'Ex.: licença-paternidade.',
};

/**
 * Gaveta para pedir (colaborador) ou lançar (RH/gestor) férias, atestado, abono ou licença.
 * Com `colaboradores`, mostra a escolha da pessoa e o lançamento já sai aprovado.
 */
export function FormAusencia({ titulo, colaboradores, aoFechar, aoEnviar }: {
  titulo: string;
  colaboradores?: Colaborador[];
  aoFechar: () => void;
  aoEnviar: (pedido: PedidoAusencia, colaboradorId?: string) => Promise<void>;
}) {
  const [tipo, setTipo] = useState<TipoAusencia>('FERIAS');
  const [colaboradorId, setColaboradorId] = useState(colaboradores?.[0]?.id ?? '');
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [emHoras, setEmHoras] = useState(false);
  const [duracao, setDuracao] = useState('02:00');
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const parcial = tipo === 'ABONO' && emHoras;
  const fimEfetivo = parcial ? inicio : fim || inicio;
  const dias = inicio && fimEfetivo >= inicio ? diasEntre(inicio, fimEfetivo) : 0;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!inicio || (!parcial && fimEfetivo < inicio)) {
      setErro('Confira as datas: o fim não pode ser antes do início.');
      return;
    }
    const [h, m] = duracao.split(':').map(Number);
    const minutos = parcial ? h! * 60 + m! : undefined;
    if (parcial && (!minutos || minutos > 480)) {
      setErro('O abono em horas vai de 1 minuto até 8 h.');
      return;
    }
    setEnviando(true);
    setErro('');
    try {
      await aoEnviar({ tipo, inicio, fim: fimEfetivo, minutos, motivo: motivo.trim() }, colaboradores ? colaboradorId : undefined);
    } catch (er) {
      setErro(mensagemDeErro(er));
      setEnviando(false);
    }
  }

  return (
    <div className="sobreposicao" onClick={aoFechar} role="presentation">
      <form className="gaveta" onSubmit={enviar} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="titulo-ausencia">
        <div className="gaveta-cabecalho">
          <div>
            <h2 id="titulo-ausencia">{titulo}</h2>
            <p>{colaboradores ? 'Lançado por você, já entra aprovado no espelho.' : 'Vai para o RH ou para sua liderança aprovar.'}</p>
          </div>
          <Dica conteudo="Fechar" rotulo lado="esquerda"><button type="button" className="botao-icone" aria-label="Fechar" onClick={aoFechar}><IconeX /></button></Dica>
        </div>

        {colaboradores && (
          <Seletor rotulo="Colaborador" valor={colaboradorId} aoMudar={setColaboradorId} comBusca={colaboradores.length > 6}
            opcoes={colaboradores.map((c) => ({ valor: c.id, rotulo: c.nome, detalhe: `Matrícula ${c.matricula}`, icone: <Avatar nome={c.nome} tamanho="p" /> }))} />
        )}

        <fieldset className="tipos-ausencia">
          <legend>Tipo</legend>
          {(Object.keys(ROTULO_AUSENCIA) as TipoAusencia[]).map((t) => {
            const Icone = ICONE_AUSENCIA[t];
            return (
              <label key={t} className={`tipo-ausencia ${t.toLowerCase()}`}>
                <input type="radio" name="tipo" value={t} checked={tipo === t} onChange={() => setTipo(t)} />
                <span className="tipo-icone"><Icone /></span>
                <strong>{ROTULO_AUSENCIA[t]}</strong>
              </label>
            );
          })}
        </fieldset>
        <p className="ajuda">{AJUDA[tipo]}</p>

        {tipo === 'ABONO' && (
          <div className="segmentado" role="radiogroup" aria-label="Duração do abono">
            <button type="button" role="radio" aria-checked={!emHoras} onClick={() => setEmHoras(false)}>Dias inteiros</button>
            <button type="button" role="radio" aria-checked={emHoras} onClick={() => setEmHoras(true)}>Algumas horas</button>
          </div>
        )}

        <div className="grade-form">
          <CampoData rotulo={parcial ? 'Dia' : 'Início'} valor={inicio} aoMudar={(d) => { setInicio(d); if (fim && d > fim) setFim(''); }} obrigatorio />
          {parcial
            ? <CampoHora rotulo="Horas abonadas" valor={duracao} aoMudar={setDuracao} min="00:05" max="08:00" obrigatorio />
            : <CampoData rotulo="Fim" valor={fim} aoMudar={setFim} min={inicio || undefined} inicioIntervalo={inicio || undefined} placeholder="Mesmo dia" />}
        </div>
        {dias > 0 && (
          <p className="resumo-ausencia">
            <IconeCalendario />{parcial ? `${horas(Number(duracao.slice(0, 2)) * 60 + Number(duracao.slice(3)))} em ${periodo(inicio, inicio)}` : `${dias} ${dias === 1 ? 'dia' : 'dias corridos'} · ${periodo(inicio, fimEfetivo)}`}
          </p>
        )}

        <label>Motivo
          <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} required placeholder={MOTIVO_EXEMPLO[tipo]} />
          <span className="ajuda">{motivo.length}/500</span>
        </label>
        {tipo === 'ATESTADO' && (
          <p className="nota linha privacidade"><IconeEscudoLgpd />Atestado é dado de saúde (LGPD): o espelho mostra só "Atestado", sem o motivo.</p>
        )}
        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
        <div className="gaveta-rodape">
          <button type="button" className="botao fantasma" onClick={aoFechar}>Cancelar</button>
          <button type="submit" className="botao primario" disabled={!inicio || !motivo.trim() || enviando || (!!colaboradores && !colaboradorId)}>
            {enviando ? 'Enviando…' : colaboradores ? 'Lançar aprovada' : 'Enviar pedido'}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Um pedido de ausência como cartão: ícone do tipo, período em destaque, motivo e situação. */
export function CartaoAusencia({ a, fuso, nome, acoes }: { a: Ausencia; fuso: string; nome?: string; acoes?: ReactNode }) {
  const Icone = ICONE_AUSENCIA[a.tipo];
  const [rotulo, tom] = ROTULO_STATUS_AUSENCIA[a.status];
  const dias = diasEntre(a.inicio, a.fim);
  return (
    <article className={`ausencia ${a.tipo.toLowerCase()} ${a.status.toLowerCase()}`}>
      <span className="ausencia-icone" aria-hidden="true"><Icone /></span>
      <div className="ausencia-corpo">
        <div className="linha entre">
          <strong>{nome ? `${nome} · ` : ''}{ROTULO_AUSENCIA[a.tipo]}</strong>
          <span className={`selo ${tom}`}>{rotulo}</span>
        </div>
        <div className="ausencia-periodo">
          {periodo(a.inicio, a.fim)}
          <span>{a.minutos ? horas(a.minutos) : `${dias} ${dias === 1 ? 'dia' : 'dias'}`}</span>
        </div>
        <p className="nota">“{a.motivo}” · pedido em {dataHora(a.solicitadoEm, fuso)}</p>
        {a.motivoDecisao && a.status !== 'APROVADA' && <p className="nota">Resposta: {a.motivoDecisao}</p>}
        {acoes && <div className="ausencia-acoes">{acoes}</div>}
      </div>
    </article>
  );
}
