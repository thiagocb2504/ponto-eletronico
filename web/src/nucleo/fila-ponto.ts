import { api } from './api';
import { ErroHttp } from './erro-http';
import { Loja, useLoja } from './loja';
import { podeBaterPonto, sessao } from './sessao';
import { EventoPonto, Localizacao, TipoRegistro } from './tipos';

const CHAVE_FILA = 'ponto.fila';
const CHAVE_REJEITADOS = 'ponto.rejeitados';
const TAMANHO_LOTE = 200;
const INTERVALO_SINCRONIZACAO_MS = 30_000;
const INTERVALO_HEARTBEAT_MS = 60_000;

export interface EventoRejeitado extends EventoPonto {
  motivo: string;
}

export type SituacaoEnvio = 'em-dia' | 'enviando' | 'offline' | 'erro';

interface EstadoFila {
  fila: EventoPonto[];
  rejeitados: EventoRejeitado[];
  situacao: SituacaoEnvio;
}

/**
 * Fila de marcações no navegador (RF16). Toda marcação entra primeiro no localStorage e só sai quando o
 * servidor confirma (CRIADO ou DUPLICADO). Queda de rede não perde marcação: ela é reenviada a cada 30 s
 * e quando o navegador volta a ficar online. O id gerado aqui torna o reenvio idempotente (ADR 0005).
 */
export const filaPonto = new Loja<EstadoFila>({ fila: ler(CHAVE_FILA), rejeitados: ler(CHAVE_REJEITADOS), situacao: 'em-dia' });

let iniciada = false;
let enviando = false;

const colaboradorAtual = () => sessao.get()?.colaboradorId;

/** Só as marcações de quem está logado (o computador é de um colaborador, mas o RH pode entrar nele). */
export const pendentesDe = (e: EstadoFila) => e.fila.filter((x) => x.colaboradorId === colaboradorAtual());
export const rejeitadosDe = (e: EstadoFila) => e.rejeitados.filter((x) => x.colaboradorId === colaboradorAtual());

/** Liga o envio periódico e o heartbeat. Pode ser chamado várias vezes. */
export function iniciarFila(): void {
  if (iniciada) {
    return;
  }
  iniciada = true;
  setInterval(() => void sincronizar(), INTERVALO_SINCRONIZACAO_MS);
  setInterval(() => void heartbeat(), INTERVALO_HEARTBEAT_MS);
  window.addEventListener('online', () => void sincronizar());
  void sincronizar();
  void heartbeat();
}

/** RF02: registra na fila na hora e tenta enviar em seguida. */
export function registrarPonto(tipo: TipoRegistro, agora = new Date(), localizacao?: Localizacao): EventoPonto {
  const colaboradorId = colaboradorAtual();
  if (!podeBaterPonto(sessao.get()) || !colaboradorId) {
    throw new Error('Este navegador não está autorizado a registrar ponto.');
  }
  const evento: EventoPonto = { id: crypto.randomUUID(), tipo, momento: agora.toISOString(), colaboradorId, localizacao };
  gravar({ fila: [...filaPonto.get().fila, evento] });
  void sincronizar();
  return evento;
}

export async function sincronizar(): Promise<void> {
  if (enviando || !podeBaterPonto(sessao.get())) {
    return;
  }
  enviando = true;
  try {
    for (let lote = pendentesDe(filaPonto.get()).slice(0, TAMANHO_LOTE); lote.length > 0;
      lote = pendentesDe(filaPonto.get()).slice(0, TAMANHO_LOTE)) {
      gravar({ situacao: 'enviando' });
      const resultados = await api.registrarPonto(lote);
      if (resultados.length === 0) {
        throw new Error('Servidor não retornou resultados');
      }
      const recusados = new Map(resultados.filter((r) => r.situacao === 'REJEITADO').map((r) => [r.id, r.motivo ?? 'Recusado']));
      const respondidos = new Set(resultados.map((r) => r.id));
      const estado = filaPonto.get();
      gravar({
        fila: estado.fila.filter((e) => !respondidos.has(e.id)),
        rejeitados: [...estado.rejeitados, ...lote.filter((e) => recusados.has(e.id)).map((e) => ({ ...e, motivo: recusados.get(e.id)! }))],
      });
    }
    gravar({ situacao: 'em-dia' });
  } catch (erro) {
    const semRede = erro instanceof ErroHttp && erro.status === 0;
    // Sem rede: o que ficou na fila vai como marcação off-line no AFD (Portaria 671).
    gravar(semRede
      ? { situacao: 'offline', fila: filaPonto.get().fila.map((e) => ({ ...e, offline: true })) }
      : { situacao: 'erro' });
  } finally {
    enviando = false;
  }
}

async function heartbeat(): Promise<void> {
  if (!podeBaterPonto(sessao.get())) {
    return;
  }
  try {
    await api.heartbeat();
  } catch {
    // offline: o RH vê o computador como offline, nada a fazer aqui
  }
}

function gravar(mudanca: Partial<EstadoFila>): void {
  const novo = { ...filaPonto.get(), ...mudanca };
  novo.rejeitados = novo.rejeitados.slice(-50);
  if (mudanca.fila) {
    localStorage.setItem(CHAVE_FILA, JSON.stringify(novo.fila));
  }
  if (mudanca.rejeitados) {
    localStorage.setItem(CHAVE_REJEITADOS, JSON.stringify(novo.rejeitados));
  }
  filaPonto.set(novo);
}

export function useFilaPonto(): EstadoFila {
  return useLoja(filaPonto);
}

function ler<T>(chave: string): T[] {
  try {
    const dados = JSON.parse(localStorage.getItem(chave) ?? '[]');
    return Array.isArray(dados) ? dados : [];
  } catch {
    return [];
  }
}

/** Só para testes: volta ao estado inicial lendo o localStorage de novo. */
export function reiniciarFilaParaTeste(): void {
  enviando = false;
  filaPonto.set({ fila: ler(CHAVE_FILA), rejeitados: ler(CHAVE_REJEITADOS), situacao: 'em-dia' });
}
