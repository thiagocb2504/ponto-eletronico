import { api } from './api';
import { ErroHttp } from './erro-http';
import { Loja, useLoja } from './loja';
import { sessao } from './sessao';
import { EstadoAtividade, TrechoAtividade } from './tipos';

/**
 * Atividade agregada (fase 5, RF15, ADR 0022). No navegador autorizado, com a jornada aberta, a Idle Detection API
 * do Chrome diz só se a pessoa está usando o computador (ATIVO) ou não (OCIOSO). Nada mais é lido: nem tela, nem
 * tecla, nem aba, nem URL. O estado vira trechos de tempo, guardados no localStorage e enviados a cada 5 minutos.
 */

/** O Chrome só aceita limite de 60 s ou mais: a pessoa fica ociosa 60 s depois do último uso. */
export const LIMITE_OCIOSO_MS = 60_000;
const INTERVALO_ENVIO_MS = 5 * 60_000;
const CHAVE = 'ponto.atividade';
/** Trecho mais curto que isso (troca de estado no mesmo instante) não é guardado. */
const DURACAO_MINIMA_MS = 1_000;

// ---- Lógica pura (testada em atividade.test.ts) ----

export interface TrechoAberto {
  estado: EstadoAtividade;
  inicio: number;
}

/**
 * Recebe as mudanças de estado e devolve os trechos fechados. Ao ficar ocioso, o trecho ocioso começa no último uso
 * (agora - limite), e o trecho ativo anterior termina ali.
 */
export class Segmentador {
  private aberto: TrechoAberto | null = null;

  get atual(): TrechoAberto | null {
    return this.aberto;
  }

  mudar(estado: EstadoAtividade, agora: number): TrechoAtividade[] {
    if (this.aberto?.estado === estado) {
      return [];
    }
    const anterior = this.aberto;
    // Nunca volta antes do início do trecho anterior (troca logo depois de começar a medir).
    const inicio = anterior ? Math.max(anterior.inicio, estado === 'OCIOSO' ? agora - LIMITE_OCIOSO_MS : agora)
      : estado === 'OCIOSO' ? agora - LIMITE_OCIOSO_MS : agora;
    const fechados = anterior ? this.fecharEm(inicio) : [];
    this.aberto = { estado, inicio };
    return fechados;
  }

  /** Fecha o trecho aberto em {@code agora} e, se {@code continuar}, abre outro igual (envio periódico). */
  cortar(agora: number, continuar = true): TrechoAtividade[] {
    if (!this.aberto) return [];
    const estado = this.aberto.estado;
    const fechados = this.fecharEm(agora);
    this.aberto = continuar ? { estado, inicio: agora } : null;
    return fechados;
  }

  private fecharEm(fim: number): TrechoAtividade[] {
    const a = this.aberto!;
    this.aberto = null;
    if (fim - a.inicio < DURACAO_MINIMA_MS) return [];
    return [{ id: crypto.randomUUID(), estado: a.estado, inicio: new Date(a.inicio).toISOString(), fim: new Date(fim).toISOString() }];
  }
}

// ---- Medição no navegador ----

export type SituacaoAtividade =
  | 'sem-suporte' // navegador sem Idle Detection API (Firefox, Safari, celular)
  | 'aguardando-permissao' // falta a pessoa permitir (um clique)
  | 'negada' // a pessoa recusou a permissão
  | 'pausada' // fora da jornada (antes da entrada, no almoço, depois da saída)
  | 'medindo';

export interface EstadoMedicao {
  situacao: SituacaoAtividade;
  estado: EstadoAtividade | null;
  desde: string | null;
  pendentes: number;
}

interface IdleDetectorLike extends EventTarget {
  userState: 'active' | 'idle' | null;
  screenState: 'locked' | 'unlocked' | null;
  start(opcoes: { threshold: number; signal: AbortSignal }): Promise<void>;
}
interface IdleDetectorClasse {
  new (): IdleDetectorLike;
  requestPermission(): Promise<'granted' | 'denied'>;
}

const Detector = (globalThis as unknown as { IdleDetector?: IdleDetectorClasse }).IdleDetector;

export const medicao = new Loja<EstadoMedicao>({
  situacao: Detector ? 'aguardando-permissao' : 'sem-suporte',
  estado: null,
  desde: null,
  pendentes: lerFila().length,
});

export const useMedicao = () => useLoja(medicao);

const segmentador = new Segmentador();
let controle: AbortController | null = null;
let envio: ReturnType<typeof setInterval> | null = null;
let enviando = false;

function lerFila(): TrechoAtividade[] {
  try {
    return JSON.parse(localStorage.getItem(CHAVE) ?? '[]') as TrechoAtividade[];
  } catch {
    return [];
  }
}

function guardar(novos: TrechoAtividade[]): void {
  if (!novos.length) return;
  const fila = [...lerFila(), ...novos];
  localStorage.setItem(CHAVE, JSON.stringify(fila));
  medicao.set({ ...medicao.get(), pendentes: fila.length });
}

function atualizar(parcial: Partial<EstadoMedicao>): void {
  medicao.set({ ...medicao.get(), ...parcial });
}

/** Envia o que estiver guardado. Recusado pelo servidor (4xx) é descartado; sem rede, fica para depois. */
export async function enviarAtividade(): Promise<void> {
  if (enviando || !sessao.get()?.dispositivoId) return;
  enviando = true;
  try {
    for (let lote = lerFila().slice(0, 200); lote.length; lote = lerFila().slice(0, 200)) {
      try {
        await api.enviarAtividade(lote);
      } catch (e) {
        if (!(e instanceof ErroHttp) || e.status === 0 || e.status >= 500 || e.status === 401) return;
      }
      const enviados = new Set(lote.map((t) => t.id));
      const resto = lerFila().filter((t) => !enviados.has(t.id));
      localStorage.setItem(CHAVE, JSON.stringify(resto));
      atualizar({ pendentes: resto.length });
    }
  } finally {
    enviando = false;
  }
}

/** Pede a permissão (precisa de um clique da pessoa) e começa a medir. */
export async function permitirMedicao(): Promise<void> {
  if (!Detector) return;
  const resposta = await Detector.requestPermission().catch(() => 'denied' as const);
  if (resposta !== 'granted') {
    atualizar({ situacao: 'negada' });
    return;
  }
  atualizar({ situacao: 'pausada' });
}

/**
 * Liga ou desliga a medição conforme a jornada. Só mede com a jornada aberta e a permissão dada; fora disso,
 * fecha o trecho e envia o que tiver.
 */
export async function medirDuranteJornada(trabalhando: boolean): Promise<void> {
  const { situacao } = medicao.get();
  if (situacao === 'sem-suporte' || situacao === 'negada') return;
  if (!trabalhando) {
    parar();
    return;
  }
  if (controle) return;
  if (situacao === 'aguardando-permissao') {
    // Permissão já dada antes? Então começa sem pedir clique.
    const permissao = await navigator.permissions?.query({ name: 'idle-detection' as PermissionName }).catch(() => null);
    if (permissao?.state !== 'granted') return;
  }
  controle = new AbortController();
  const detector = new Detector!();
  const aoMudar = () => {
    const estado: EstadoAtividade = detector.userState === 'idle' || detector.screenState === 'locked' ? 'OCIOSO' : 'ATIVO';
    guardar(segmentador.mudar(estado, Date.now()));
    atualizar({ situacao: 'medindo', estado, desde: new Date(segmentador.atual!.inicio).toISOString() });
  };
  detector.addEventListener('change', aoMudar);
  try {
    await detector.start({ threshold: LIMITE_OCIOSO_MS, signal: controle.signal });
  } catch {
    controle = null;
    atualizar({ situacao: 'aguardando-permissao' });
    return;
  }
  aoMudar();
  envio = setInterval(() => {
    guardar(segmentador.cortar(Date.now()));
    void enviarAtividade();
  }, INTERVALO_ENVIO_MS);
  window.addEventListener('pagehide', aoSair);
  void enviarAtividade();
}

function aoSair(): void {
  guardar(segmentador.cortar(Date.now(), false));
}

/** Para de medir (fim da jornada, almoço ou saída da tela) e envia o que tiver. */
export function parar(): void {
  if (controle) {
    controle.abort();
    controle = null;
  }
  if (envio) {
    clearInterval(envio);
    envio = null;
  }
  window.removeEventListener('pagehide', aoSair);
  guardar(segmentador.cortar(Date.now(), false));
  const { situacao } = medicao.get();
  if (situacao === 'medindo') atualizar({ situacao: 'pausada', estado: null, desde: null });
  void enviarAtividade();
}
