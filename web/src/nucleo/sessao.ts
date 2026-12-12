import { Loja, useLoja } from './loja';
import { Sessao } from './tipos';

const CHAVE = 'ponto.sessao';

/**
 * Sessão: JWT no sessionStorage (some ao fechar a aba), nunca em localStorage nem cookie.
 * Expira junto com o token. As rotas protegidas reagem à mudança e mandam para o login.
 */
export const sessao = new Loja<Sessao | null>(carregar());

/** Por que a última sessão acabou (o login mostra o aviso). */
export let motivoSaida: 'expirou' | null = null;

const CHAVE_FUSO = 'ponto.fuso';

/**
 * Fuso da empresa da última sessão neste navegador (não é dado pessoal). O relógio do login usa para mostrar a hora
 * da empresa antes de alguém entrar; sem sessão anterior, cai no fuso do computador.
 */
export function ultimoFuso(): string {
  return localStorage.getItem(CHAVE_FUSO) ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function guardarSessao(s: Sessao): void {
  sessionStorage.setItem(CHAVE, JSON.stringify(s));
  if (s.fusoHorario) localStorage.setItem(CHAVE_FUSO, s.fusoHorario);
  motivoSaida = null;
  sessao.set(s);
}

export function sair(motivo: 'expirou' | null = null): void {
  sessionStorage.removeItem(CHAVE);
  motivoSaida = motivo;
  sessao.set(null);
}

/** Token válido ou null (e encerra a sessão se expirou). */
export function tokenAtual(): string | null {
  const s = sessao.get();
  if (!s) {
    return null;
  }
  if (Date.parse(s.expiraEm) <= Date.now()) {
    sair('expirou');
    return null;
  }
  return s.token;
}

export const ehRh = (s: Sessao | null) => s?.perfil === 'RH';
export const ehGestor = (s: Sessao | null) => s?.perfil === 'GESTOR';
/** RH (empresa toda) ou gestor (só a própria equipe) acompanham pessoas (ADR 0016). */
export const acompanhaEquipe = (s: Sessao | null) => ehRh(s) || ehGestor(s);
/** A sessão pode registrar ponto: navegador autorizado do próprio colaborador ou celular liberado pelo RH. */
export const podeBaterPonto = (s: Sessao | null) => !!s?.dispositivoId || (!!s?.pontoCelular && !!s.colaboradorId);
/** Marca pelo celular: pede a localização no momento da marcação. */
export const marcaPeloCelular = (s: Sessao | null) => !s?.dispositivoId && !!s?.pontoCelular;
export const fusoDe = (s: Sessao | null) => s?.fusoHorario ?? 'America/Sao_Paulo';

/** Página inicial conforme o que a sessão pode fazer. */
export function inicioDe(s: Sessao | null): string {
  return podeBaterPonto(s) ? '/ponto' : acompanhaEquipe(s) ? '/status' : '/meu-ponto';
}

export function useSessao(): Sessao | null {
  return useLoja(sessao);
}

export function useFuso(): string {
  return fusoDe(useSessao());
}

function carregar(): Sessao | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(CHAVE) ?? 'null') as Sessao | null;
    return s && Date.parse(s.expiraEm) > Date.now() ? s : null;
  } catch {
    return null;
  }
}
