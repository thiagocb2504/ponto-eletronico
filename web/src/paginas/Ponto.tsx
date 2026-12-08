import type React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Mensagem, useTitulo } from '../componentes/comuns';
import { AnelProgresso, LegendaDia, LinhaDoTempo } from '../componentes/graficos';
import { IconeCafe, IconeDireita, IconeEntrar, IconeSair } from '../componentes/icones';
import { api } from '../nucleo/api';
import { MarcaDoDia, resumirDia, saudacao } from '../nucleo/dia';
import { pendentesDe, registrarPonto, rejeitadosDe, useFilaPonto } from '../nucleo/fila-ponto';
import { JORNADA, ROTULO_REGISTRO, hoje, hora, horas, mensagemDeErro } from '../nucleo/formato';
import { useFuso, useSessao } from '../nucleo/sessao';
import { TipoRegistro } from '../nucleo/tipos';
import { Dica, DicaInfo } from '../componentes/Dica';

const TIPOS: TipoRegistro[] = ['ENTRADA', 'ALMOCO_INICIO', 'ALMOCO_FIM', 'SAIDA'];
const VERBO: Record<TipoRegistro, string> = {
  ENTRADA: 'Registrar entrada', ALMOCO_INICIO: 'Sair para o almoço', ALMOCO_FIM: 'Voltar do almoço', SAIDA: 'Registrar saída',
};
const ICONE: Record<TipoRegistro, () => React.ReactNode> = {
  ENTRADA: IconeEntrar, ALMOCO_INICIO: IconeCafe, ALMOCO_FIM: IconeEntrar, SAIDA: IconeSair,
};

/**
 * RF02: o painel do dia do colaborador. Um botão grande com a próxima marcação (só sugestão: as outras
 * continuam a um clique, nenhuma é bloqueada), linha do tempo do dia, anel das horas e previsão de saída.
 */
export function Ponto() {
  useTitulo('Bater ponto');
  const fuso = useFuso();
  const sessao = useSessao();
  const estadoFila = useFilaPonto();
  const pendentes = pendentesDe(estadoFila);
  const rejeitados = rejeitadosDe(estadoFila);
  const [agora, setAgora] = useState(() => new Date());
  const [mensagem, setMensagem] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  const [registrando, setRegistrando] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const dia = hoje(fuso);
  // Recarrega do servidor quando a fila esvazia (o que estava pendente foi gravado).
  const doServidor = useQuery({ queryKey: ['ponto-hoje', dia, pendentes.length], queryFn: () => api.meusRegistros(dia, dia) });

  const marcas = useMemo<MarcaDoDia[]>(() => {
    const servidor = doServidor.data ?? [];
    const ids = new Set(servidor.map((r) => r.id));
    return [
      ...servidor.map((r) => ({ id: r.id, tipo: r.tipo, momento: r.momento, desconsiderada: r.desconsiderado, origemRh: r.origem === 'RH' })),
      ...pendentes.filter((e) => !ids.has(e.id) && hoje(fuso, new Date(e.momento)) === dia)
        .map((e) => ({ id: e.id, tipo: e.tipo, momento: e.momento, pendente: true })),
    ];
  }, [doServidor.data, pendentes, fuso, dia]);

  // Recalcula a cada minuto (o relógio de segundos não precisa redesenhar a linha do tempo).
  const minutoAtual = Math.floor(agora.getTime() / 60_000);
  const resumo = useMemo(() => resumirDia(marcas, fuso, new Date(minutoAtual * 60_000), JORNADA.horasPorDia * 60), [marcas, fuso, minutoAtual]);
  const proxima = resumo.proxima;
  const Icone = ICONE[proxima];

  function registrar(tipo: TipoRegistro) {
    setRegistrando(true);
    try {
      const evento = registrarPonto(tipo);
      setMensagem({ tipo: 'ok', texto: `${ROTULO_REGISTRO[tipo]} registrada às ${hora(evento.momento, fuso)}.` });
    } catch (e) {
      setMensagem({ tipo: 'erro', texto: mensagemDeErro(e) });
    } finally {
      setTimeout(() => setRegistrando(false), 1500); // evita duplo clique acidental
    }
  }

  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, ...o }).format(agora);
  const estadoTexto = {
    fora: 'Você ainda não registrou entrada hoje',
    trabalhando: `Trabalhando desde ${hora(resumo.desde, fuso)}`,
    intervalo: `Em intervalo desde ${hora(resumo.desde, fuso)}`,
    encerrado: `Dia encerrado às ${hora(resumo.desde, fuso)}`,
  }[resumo.estado];
  const restante = Math.max(0, JORNADA.horasPorDia * 60 - resumo.trabalhadoMin);

  return (
    <div className="pagina">
      <div className="painel-ponto">
        <section className="heroi" aria-labelledby="titulo-ponto">
          <div className="ponto-topo">
            <div className="empilhar">
              <span className="heroi-rotulo">{fmt({ weekday: 'long', day: 'numeric', month: 'long' })}</span>
              <h1 id="titulo-ponto">{saudacao(agora, fuso)}, {sessao?.nome.split(' ')[0]}</h1>
              <span className="estado-agora"><span className={`ponto-estado ${resumo.estado === 'intervalo' ? 'almoco' : resumo.estado === 'trabalhando' ? 'trabalhando' : 'sem'}`} />{estadoTexto}</span>
            </div>
            <div className="relogio" aria-label={`Agora são ${fmt({ hour: '2-digit', minute: '2-digit' })}`}>
              {fmt({ hour: '2-digit', minute: '2-digit' })}<small>{fmt({ second: '2-digit' }).padStart(2, '0')}</small>
            </div>
          </div>

          <div className="acao-principal">
            <Dica conteudo="Próxima marcação sugerida" detalhe="Registra com o horário de agora. Sem internet, fica guardada e é enviada depois." lado="baixo">
            <button type="button" className="botao acao" disabled={registrando} onClick={() => registrar(proxima)}>
              <span className="linha"><Icone />{VERBO[proxima]}</span>
              <kbd>agora · {fmt({ hour: '2-digit', minute: '2-digit' })}</kbd>
            </button>
            </Dica>
            <div className="outras-acoes" aria-label="Outras marcações">
              {TIPOS.filter((t) => t !== proxima).map((t) => (
                <Dica key={t} conteudo={`Registrar ${ROTULO_REGISTRO[t].toLowerCase()} agora`} detalhe="Nenhuma marcação é bloqueada: se sair fora de ordem, peça ajuste depois." lado="baixo">
                  <button type="button" className="botao pequeno" disabled={registrando} onClick={() => registrar(t)}>{ROTULO_REGISTRO[t]}</button>
                </Dica>
              ))}
            </div>
          </div>

          <div className="empilhar">
            <div className="linha entre"><h2>Seu dia</h2><LegendaDia /></div>
            <LinhaDoTempo dia={resumo} completa />
          </div>
        </section>

        <aside className="cartao resumo-dia cartao-corpo" aria-label="Resumo de hoje">
          <div className="anel-bloco">
            <AnelProgresso valorMin={resumo.trabalhadoMin} totalMin={JORNADA.horasPorDia * 60} />
            <div className="empilhar">
              <h2>Horas de hoje</h2>
              <p className="suave">{restante > 0 ? `Faltam ${horas(restante)} para fechar ${JORNADA.horasPorDia}h.` : `Jornada de ${JORNADA.horasPorDia}h completa.`}</p>
            </div>
          </div>
          <div className="resumo-lista">
            <div><span>Trabalhado</span><strong>{horas(resumo.trabalhadoMin)}</strong></div>
            <div><span>Intervalo</span><strong>{horas(resumo.intervaloMin)}</strong></div>
            <div>
              {resumo.estado === 'intervalo' && resumo.fimIntervaloMinimo
                ? <><span>1h de almoço às</span><strong>{hora(resumo.fimIntervaloMinimo.toISOString(), fuso)}</strong></>
                : <><span className="linha">Previsão de saída<DicaInfo sobre="Previsão de saída" conteudo={`Quando você completa ${JORNADA.horasPorDia}h hoje`} detalhe="Considera o que já trabalhou e supõe que não haverá outra pausa." /></span><strong>{resumo.previsaoSaida ? hora(resumo.previsaoSaida.toISOString(), fuso) : '—'}</strong></>}
            </div>
            <div><span>Próxima</span><strong className="linha">{ROTULO_REGISTRO[proxima]}<IconeDireita /></strong></div>
          </div>
          {mensagem && <Mensagem tipo={mensagem.tipo}>{mensagem.texto}</Mensagem>}
          {pendentes.length > 0 && (
            <Mensagem tipo="aviso">
              {pendentes.length} marcação(ões) guardada(s) neste navegador{estadoFila.situacao === 'offline' ? ', sem conexão' : ''}.
              O envio é automático; não limpe os dados do navegador até este aviso sumir.
            </Mensagem>
          )}
          {rejeitados.length > 0 && (
            <Mensagem tipo="erro">{rejeitados.length} marcação(ões) recusada(s): {rejeitados.at(-1)!.motivo}. Peça um ajuste em "Meu ponto".</Mensagem>
          )}
          {doServidor.error && (doServidor.error as { status?: number }).status !== 0 && <Mensagem tipo="erro">{mensagemDeErro(doServidor.error)}</Mensagem>}
        </aside>
      </div>
    </div>
  );
}
