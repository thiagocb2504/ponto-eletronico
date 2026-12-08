import { vi } from 'vitest';
import { Sessao } from './tipos';

export function sessaoDeTeste(extra: Partial<Sessao> = {}): Sessao {
  return {
    token: 'jwt-de-teste', expiraEm: new Date(Date.now() + 3_600_000).toISOString(), usuarioId: 'u1', empresaId: 'e1',
    perfil: 'COLABORADOR', nome: 'Ana Souza', colaboradorId: 'c1', fusoHorario: 'America/Sao_Paulo', ...extra,
  };
}

export type Rota = (url: string, init: RequestInit) => Response | Promise<Response>;

/** Substitui o fetch global; cada chamada passa pela função e fica registrada. */
export function simularFetch(rota: Rota) {
  const chamadas: { url: string; init: RequestInit }[] = [];
  const espiao = vi.fn(async (entrada: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(entrada);
    chamadas.push({ url, init });
    return rota(url, init);
  });
  vi.stubGlobal('fetch', espiao);
  return chamadas;
}

export const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
