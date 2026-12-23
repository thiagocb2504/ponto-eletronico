import type React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Mensagem, useTitulo } from '../componentes/comuns';
import { AnelProgresso, LegendaDia, LinhaDoTempo } from '../componentes/graficos';
import { Link } from 'react-router';
import { Lembretes } from '../componentes/Lembretes';
import { IconeCafe, IconeDireita, IconeEntrar, IconeRecibo, IconeSair } from '../componentes/icones';
import { api } from '../nucleo/api';
import { MarcaDoDia, minutoNoFuso, resumirDia, saudacao } from '../nucleo/dia';
import { pendentesDe, registrarPonto, rejeitadosDe, useFilaPonto } from '../nucleo/fila-ponto';
import { ROTULO_REGISTRO, hoje, hora, horas, mensagemDeErro, somarDias } from '../nucleo/formato';
import { lerLocalizacao } from '../nucleo/localizacao';
import { marcaPeloCelular, useFuso, useSessao } from '../nucleo/sessao';
import { TipoRegistro } from '../nucleo/tipos';
import { Dica, DicaInfo } from '../componentes/Dica';
import { MedicaoAtividade, ProjetoAtual } from '../componentes/NaJornada';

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

  const acesso = useQuery({ queryKey: ['meu-acesso'], queryFn: api.meuAcesso });
  const carga = acesso.data?.cargaDiariaMinutos ?? 480;
  const noturna = !!acesso.data?.noturna;
  const celular = marcaPeloCelular(sessao);
  // Escala noturna: até o meio-dia, o dia de trabalho ainda é o de ontem (o turno começou às 22h).
  const diaDe = (momento: Date) => (noturna && minutoNoFuso(momento, fuso) < 12 * 60 ? somarDias(hoje(fuso, momento), -1) : hoje(fuso, momento));
  const dia = diaDe(agora);
  // Recarrega do servidor quando a fila esvazia (o que estava pendente foi gravado).
  const doServidor = useQuery({
    queryKey: ['ponto-hoje', dia, noturna, pendentes.length],
    queryFn: () => api.meusRegistros(dia, noturna ? somarDias(dia, 1) : dia),
  });

  const marcas = useMemo<MarcaDoDia[]>(() => {
    const servidor = doServidor.data ?? [];
    const ids = new Set(servidor.map((r) => r.id));
    return [
      ...servidor.filter((r) => diaDe(new Date(r.momento)) === dia)
        .map((r) => ({ id: r.id, tipo: r.tipo, momento: r.momento, desconsiderada: r.desconsiderado, origemRh: r.origem === 'RH' })),
      ...pendentes.filter((e) => !ids.has(e.id) && diaDe(new Date(e.momento)) === dia)
        .map((e) => ({ id: e.id, tipo: e.tipo, momento: e.momento, pendente: true })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doServidor.data, pendentes, fuso, dia, noturna]);

  // Recalcula a cada minuto (o relógio de segundos não precisa redesenhar a linha do tempo).
  const minutoAtual = Math.floor(agora.getTime() / 60_000);
  const resumo = useMemo(() => resumirDia(marcas, fuso, new Date(minutoAtual * 60_000), carga, noturna ? dia : undefined),
    [marcas, fuso, minutoAtual, carga, noturna, dia]);
  const proxima = resumo.proxima;
  // Último horário válido de cada marcação do dia, para o resumo embaixo da linha do tempo.
  const horarioDe = (t: TipoRegistro) => marcas.filter((m) => m.tipo === t && !m.desconsiderada).map((m) => m.momento).sort().at(-1);
  const ultimoComprovante = [...(doServidor.data ?? [])].filter((r) => r.nsr && !r.desconsiderado).sort((a, b) => a.momento.localeCompare(b.momento)).at(-1);
  const Icone = ICONE[proxima];

  async function registrar(tipo: TipoRegistro) {
    setRegistrando(true);
    const momento = new Date(); // o horário é o do clique, não o de quando a localização chegar
    try {
      let localizacao;
      if (celular) {
        setMensagem({ tipo: 'ok', texto: 'Conferindo a localização…' });
        localizacao = await lerLocalizacao();
      }
      const evento = registrarPonto(tipo, momento, localizacao);
      const semLocal = celular && !localizacao ? ' Sem localização: o RH vai conferir esta marcação.' : '';
      setMensagem({ tipo: 'ok', texto: `${ROTULO_REGISTRO[tipo]} registrada às ${hora(evento.momento, fuso)}.${semLocal}` });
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
  const restante = Math.max(0, carga - resumo.trabalhadoMin);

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
            <button type="button" className="botao acao" disabled={registrando} onClick={() => void registrar(proxima)}>
              <span className="linha"><Icone />{VERBO[proxima]}</span>
              <kbd>agora · {fmt({ hour: '2-digit', minute: '2-digit' })}</kbd>
            </button>
            </Dica>
            <div className="outras-acoes" aria-label="Outras marcações">
              {TIPOS.filter((t) => t !== proxima).map((t) => (
                <Dica key={t} conteudo={`Registrar ${ROTULO_REGISTRO[t].toLowerCase()} agora`} detalhe="Nenhuma marcação é bloqueada: se sair fora de ordem, peça ajuste depois." lado="baixo">
                  <button type="button" className="botao pequeno" disabled={registrando} onClick={() => void registrar(t)}>{ROTULO_REGISTRO[t]}</button>
                </Dica>
              ))}
            </div>
            {/* A confirmação fica junto do botão: no celular, o resumo está fora da tela. */}
            {mensagem && <Mensagem tipo={mensagem.tipo}>{mensagem.texto}</Mensagem>}
          </div>

          <div className="empilhar seu-dia">
            <div className="linha entre"><h2>Seu dia</h2><LegendaDia /></div>
            <LinhaDoTempo dia={resumo} completa />
            <dl className="marcacoes-dia">
              {TIPOS.map((t) => {
                const momento = horarioDe(t);
                return <div key={t} className={momento ? 'feita' : undefined}><dt>{ROTULO_REGISTRO[t]}</dt><dd>{momento ? hora(momento, fuso) : <span aria-label="sem registro">—</span>}</dd></div>;
              })}
            </dl>
          </div>
        </section>

        <aside className="cartao resumo-dia cartao-corpo" aria-label="Resumo de hoje">
          <div className="anel-bloco">
            <AnelProgresso valorMin={resumo.trabalhadoMin} totalMin={carga} />
            <div className="empilhar">
              <h2>Horas de hoje</h2>
              <p className="suave">{restante > 0 ? `Faltam ${horas(restante)} para fechar ${horas(carga)}.` : `Jornada de ${horas(carga)} completa.`}</p>
              {acesso.data && <p className="nota">{acesso.data.escalaDescricao}</p>}
            </div>
          </div>
          <div className="resumo-lista">
            <div><span>Trabalhado</span><strong>{horas(resumo.trabalhadoMin)}</strong></div>
            <div><span>Intervalo</span><strong>{horas(resumo.intervaloMin)}</strong></div>
            <div>
              {resumo.estado === 'intervalo' && resumo.fimIntervaloMinimo
                ? <><span>1h de almoço às</span><strong>{hora(resumo.fimIntervaloMinimo.toISOString(), fuso)}</strong></>
                : <><span className="linha">Previsão de saída<DicaInfo sobre="Previsão de saída" conteudo={`Quando você completa ${horas(carga)} hoje`} detalhe="Considera o que já trabalhou e supõe que não haverá outra pausa." /></span><strong>{resumo.previsaoSaida ? hora(resumo.previsaoSaida.toISOString(), fuso) : '—'}</strong></>}
            </div>
            <div><span>Próxima</span><strong>{ROTULO_REGISTRO[proxima]}</strong></div>
          </div>
          {celular && (
            <Mensagem tipo="info">
              Ponto pelo celular{acesso.data?.areaNome ? ` (área: ${acesso.data.areaNome})` : ''}. A localização é lida só no
              momento da marcação e o sistema guarda apenas a distância até a área. Fora dela, a marcação vale e o RH confere.
            </Mensagem>
          )}
          {ultimoComprovante && (
            <Link to={`/comprovante/${ultimoComprovante.id}`} className="comprovante-rapido">
              <IconeRecibo /><span>Comprovante da {ROTULO_REGISTRO[ultimoComprovante.tipo].toLowerCase()} das {hora(ultimoComprovante.momento, fuso)}<small>NSR {String(ultimoComprovante.nsr).padStart(9, '0')}</small></span><IconeDireita />
            </Link>
          )}
          <Lembretes registrosHoje={doServidor.data ?? []} />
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

        <section className="cartao cartao-corpo durante-jornada" aria-label="Durante a jornada">
          <ProjetoAtual trabalhando={resumo.estado === 'trabalhando'} dia={dia} fuso={fuso} />
          {!celular && <MedicaoAtividade trabalhando={resumo.estado === 'trabalhando'} fuso={fuso} />}
        </section>
      </div>
    </div>
  );
}
