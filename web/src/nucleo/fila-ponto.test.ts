import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { filaPonto, pendentesDe, registrarPonto, reiniciarFilaParaTeste, rejeitadosDe, sincronizar } from './fila-ponto';
import { guardarSessao } from './sessao';
import { json, sessaoDeTeste, simularFetch } from './teste-apoio';
import { EventoPonto } from './tipos';

const espera = () => new Promise((r) => setTimeout(r));
const corpo = (init: RequestInit) => JSON.parse(String(init.body)) as { registros: { id: string }[] };

describe('fila de ponto no navegador (RF16)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    reiniciarFilaParaTeste();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('guarda no localStorage antes de enviar e tira quando o servidor confirma', async () => {
    guardarSessao(sessaoDeTeste({ dispositivoId: 'd1' }));
    const chamadas = simularFetch((_url, init) => json(corpo(init).registros.map((r) => ({ id: r.id, situacao: 'CRIADO' }))));

    const evento = registrarPonto('ENTRADA');
    expect(JSON.parse(localStorage.getItem('ponto.fila')!)).toHaveLength(1);
    await espera();

    expect(corpo(chamadas[0]!.init).registros).toEqual([{ id: evento.id, tipo: 'ENTRADA', momento: evento.momento }]);
    expect(pendentesDe(filaPonto.get())).toHaveLength(0);
    expect(filaPonto.get().situacao).toBe('em-dia');
  });

  it('sem conexão a marcação fica guardada e vai no próximo envio', async () => {
    guardarSessao(sessaoDeTeste({ dispositivoId: 'd1' }));
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
    registrarPonto('SAIDA');
    await espera();
    expect(filaPonto.get().situacao).toBe('offline');
    expect(pendentesDe(filaPonto.get())).toHaveLength(1);

    simularFetch((_url, init) => json(corpo(init).registros.map((r) => ({ id: r.id, situacao: 'DUPLICADO' }))));
    await sincronizar();
    expect(pendentesDe(filaPonto.get())).toHaveLength(0);
  });

  it('sobrevive a fechar o navegador: a fila é lida de volta do localStorage', () => {
    const salvo: EventoPonto[] = [{ id: 'x', tipo: 'ENTRADA', momento: '2026-12-07T11:00:00Z', colaboradorId: 'c1' }];
    localStorage.setItem('ponto.fila', JSON.stringify(salvo));
    reiniciarFilaParaTeste();
    guardarSessao(sessaoDeTeste());
    expect(pendentesDe(filaPonto.get())).toHaveLength(1);
  });

  it('marcação recusada sai da fila e fica visível com o motivo', async () => {
    guardarSessao(sessaoDeTeste({ dispositivoId: 'd1' }));
    simularFetch((_url, init) => json(corpo(init).registros.map((r) => ({ id: r.id, situacao: 'REJEITADO', motivo: 'Momento no futuro' }))));
    registrarPonto('ENTRADA');
    await espera();

    expect(pendentesDe(filaPonto.get())).toHaveLength(0);
    expect(rejeitadosDe(filaPonto.get())).toEqual([expect.objectContaining({ motivo: 'Momento no futuro' })]);
  });

  it('sessão sem navegador autorizado não registra', () => {
    guardarSessao(sessaoDeTeste());
    expect(() => registrarPonto('ENTRADA')).toThrow('não está autorizado');
  });

  it('só envia as marcações de quem está logado', async () => {
    localStorage.setItem('ponto.fila', JSON.stringify([
      { id: 'de-outro', tipo: 'ENTRADA', momento: '2026-12-07T11:00:00Z', colaboradorId: 'c2' },
      { id: 'minha', tipo: 'ENTRADA', momento: '2026-12-07T11:00:00Z', colaboradorId: 'c1' },
    ]));
    reiniciarFilaParaTeste();
    guardarSessao(sessaoDeTeste({ dispositivoId: 'd1' }));
    const chamadas = simularFetch(() => json([{ id: 'minha', situacao: 'CRIADO' }]));
    await sincronizar();

    expect(corpo(chamadas[0]!.init).registros.map((r) => r.id)).toEqual(['minha']);
    expect(JSON.parse(localStorage.getItem('ponto.fila')!).map((e: EventoPonto) => e.id)).toEqual(['de-outro']);
  });
});
