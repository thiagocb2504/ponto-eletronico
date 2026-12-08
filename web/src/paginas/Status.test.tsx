import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { guardarSessao } from '../nucleo/sessao';
import { json, sessaoDeTeste, simularFetch } from '../nucleo/teste-apoio';
import { StatusColaborador } from '../nucleo/tipos';
import { Status } from './Status';

describe('quadro Agora (RF07)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('conta por situação e os contadores filtram o quadro', async () => {
    guardarSessao(sessaoDeTeste({ perfil: 'RH' }));
    const lista: StatusColaborador[] = [
      { colaboradorId: '1', nome: 'Ana Souza', matricula: '01', estado: 'TRABALHANDO', online: true, ultimaMarcacao: '2026-12-07T11:00:00Z' },
      { colaboradorId: '2', nome: 'Bia Lima', matricula: '02', estado: 'EM_ALMOCO', online: false },
      { colaboradorId: '3', nome: 'Caio Reis', matricula: '03', estado: 'TRABALHANDO', online: true },
    ];
    simularFetch(() => json(lista));

    const { container } = render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><Status /></MemoryRouter></QueryClientProvider>);

    expect(await screen.findByText('Caio Reis')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('3 de 3 pessoas na jornada agora');
    const numeros = [...container.querySelectorAll('.filtro-num')].map((e) => e.textContent);
    expect(numeros).toEqual(['3', '2', '1', '0', '0', '1']);
    expect(screen.getByText('Trabalhando desde 08:00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Em intervalo/ }));
    expect(screen.queryByText('Ana Souza')).not.toBeInTheDocument();
    expect(screen.getByText('Bia Lima')).toBeInTheDocument();
  });
});
