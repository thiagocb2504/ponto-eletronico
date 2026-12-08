import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { ErroHttp } from './erro-http';
import { guardarSessao, motivoSaida, sessao } from './sessao';
import { json, sessaoDeTeste, simularFetch } from './teste-apoio';

describe('cliente da API', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('envia o token nas chamadas à API, mas não no login', async () => {
    guardarSessao(sessaoDeTeste({ perfil: 'RH' }));
    const chamadas = simularFetch(() => json([]));
    await api.status();
    await api.login('a@b.c', 'senha').catch(() => undefined);

    expect((chamadas[0]!.init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-de-teste');
    expect((chamadas[1]!.init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('401 encerra a sessão e marca que expirou', async () => {
    guardarSessao(sessaoDeTeste());
    simularFetch(() => json({ detail: 'expirado' }, 401));

    await expect(api.meusAjustes()).rejects.toBeInstanceOf(ErroHttp);
    expect(sessao.get()).toBeNull();
    expect(sessionStorage.getItem('ponto.sessao')).toBeNull();
    expect(motivoSaida).toBe('expirou');
  });

  it('sessão expirada não envia token', async () => {
    guardarSessao(sessaoDeTeste({ expiraEm: new Date(Date.now() - 1000).toISOString() }));
    const chamadas = simularFetch(() => json([]));
    await api.meusAjustes();
    expect((chamadas[0]!.init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('traz a mensagem do ProblemDetail e trata falta de rede como status 0', async () => {
    guardarSessao(sessaoDeTeste());
    simularFetch(() => json({ detail: 'CPF inválido' }, 422));
    await expect(api.definirCredencial('c1', 'CPF', '1')).rejects.toMatchObject({ status: 422, detalhe: 'CPF inválido' });

    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(api.status()).rejects.toMatchObject({ status: 0 });
  });
});
