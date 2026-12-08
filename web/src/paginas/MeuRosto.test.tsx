import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { guardarSessao } from '../nucleo/sessao';
import { json, sessaoDeTeste, simularFetch } from '../nucleo/teste-apoio';
import { MeuRosto } from './MeuRosto';

const tela = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><MeuRosto /></MemoryRouter></QueryClientProvider>);

describe('Meu rosto (LGPD)', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });
  afterEach(() => vi.unstubAllGlobals());

  it('no computador autorizado, só libera o cadastro depois de aceitar o termo', async () => {
    guardarSessao(sessaoDeTeste({ dispositivoId: 'd1' }));
    simularFetch(() => json({ cadastrado: false, amostras: 0 }));
    tela();
    const botao = await screen.findByRole('button', { name: 'Cadastrar meu rosto' });
    expect(botao).toBeDisabled();
    expect(screen.getByText(/Nenhuma foto ou vídeo é gravado ou enviado/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(botao).toBeEnabled();
  });

  it('fora do computador autorizado, orienta em vez de cadastrar', async () => {
    guardarSessao(sessaoDeTeste());
    simularFetch(() => json({ cadastrado: false, amostras: 0 }));
    tela();
    expect(await screen.findByText(/O cadastro é feito no seu computador de trabalho autorizado/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cadastrar meu rosto' })).toBeNull();
  });

  it('com cadastro, o titular apaga com confirmação', async () => {
    guardarSessao(sessaoDeTeste({ dispositivoId: 'd1' }));
    const chamadas = simularFetch((_url, init) => init.method === 'DELETE'
      ? new Response(null, { status: 204 })
      : json(chamadasDelete() ? { cadastrado: false, amostras: 0 } : { cadastrado: true, desde: '2026-12-07T15:00:00Z', amostras: 5 }));
    const chamadasDelete = () => chamadas.some((c) => c.init.method === 'DELETE');
    tela();
    fireEvent.click(await screen.findByRole('button', { name: 'Apagar meu cadastro facial' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sim, apagar' }));
    await waitFor(() => expect(screen.getByText(/Os dados do seu rosto foram eliminados/)).toBeInTheDocument());
    expect(chamadas.find((c) => c.init.method === 'DELETE')!.url).toBe('/api/ponto/facial');
  });
});
