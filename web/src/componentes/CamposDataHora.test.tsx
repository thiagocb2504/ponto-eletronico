import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { CampoData, CampoHora, celulasDoMes, lerDataBr, lerHora, mesmoDiaEm } from './CamposDataHora';

const comConsultas = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

describe('campos de data e hora do sistema', () => {
  it('lê a data digitada em vários formatos e recusa data inexistente', () => {
    expect(lerDataBr('09/12/2026')).toBe('2026-12-09');
    expect(lerDataBr('9/1/26')).toBe('2026-01-09');
    expect(lerDataBr('09122026')).toBe('2026-12-09');
    expect(lerDataBr('31/02/2026')).toBeNull();
    expect(lerDataBr('abc')).toBeNull();
  });

  it('mês em 6 semanas começando na segunda; PageUp mantém o dia (limitado ao fim do mês)', () => {
    const c = celulasDoMes('2026-12');
    expect(c).toHaveLength(42);
    expect(c[0]).toBe('2026-11-30'); // segunda
    expect(c[1]).toBe('2026-12-01');
    expect(mesmoDiaEm('2026-01-31', 1)).toBe('2026-02-28');
    expect(mesmoDiaEm('2026-03-15', -1)).toBe('2026-02-15');
  });

  it('lê a hora digitada', () => {
    expect(lerHora('8')).toBe('08:00');
    expect(lerHora('830')).toBe('08:30');
    expect(lerHora('8h30')).toBe('08:30');
    expect(lerHora('25:00')).toBeNull();
  });

  it('escolhe a data no calendário com o mouse e com o teclado', () => {
    function Exemplo() {
      const [v, setV] = useState('2026-12-09');
      return <><CampoData rotulo="Dia" valor={v} aoMudar={setV} /><output>{v}</output></>;
    }
    comConsultas(<Exemplo />);
    fireEvent.click(screen.getByRole('button', { name: /Dia 09\/12\/2026/ }));
    expect(screen.getByRole('grid', { name: /Dezembro de 2026/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('gridcell', { name: /^15 de dezembro/ }));
    expect(document.querySelector('output')).toHaveTextContent('2026-12-15');

    fireEvent.click(screen.getByRole('button', { name: /Dia 15\/12\/2026/ }));
    const grade = screen.getByRole('grid');
    fireEvent.keyDown(grade, { key: 'ArrowRight' });
    fireEvent.keyDown(grade, { key: 'ArrowDown' });
    fireEvent.keyDown(grade, { key: 'Enter' });
    expect(document.querySelector('output')).toHaveTextContent('2026-12-23');
  });

  it('respeita o mínimo e destaca o intervalo a partir do início', () => {
    function Exemplo() {
      const [v, setV] = useState('2026-12-24');
      return <><CampoData rotulo="Fim" valor={v} aoMudar={setV} min="2026-12-21" inicioIntervalo="2026-12-21" /><output>{v}</output></>;
    }
    comConsultas(<Exemplo />);
    fireEvent.click(screen.getByRole('button', { name: /Fim/ }));
    expect(screen.getByRole('gridcell', { name: /^22 de dezembro/ })).toHaveClass('no-intervalo');
    fireEvent.click(screen.getByRole('gridcell', { name: /^10 de dezembro/ }));
    expect(document.querySelector('output')).toHaveTextContent('2026-12-24');
  });

  it('hora em duas colunas, sem passar do máximo', () => {
    function Exemplo() {
      const [v, setV] = useState('02:00');
      return <><CampoHora rotulo="Horas abonadas" valor={v} aoMudar={setV} max="08:00" /><output>{v}</output></>;
    }
    render(<Exemplo />);
    fireEvent.click(screen.getByRole('button', { name: /Horas abonadas/ }));
    expect(screen.getAllByRole('option', { name: /^\d\d$/ }).filter((o) => o.closest('[aria-label="Hora"]'))).toHaveLength(9);
    fireEvent.click(screen.getByRole('option', { name: '03' }));
    fireEvent.click(screen.getAllByRole('option', { name: '30' })[0]!);
    expect(document.querySelector('output')).toHaveTextContent('03:30');
  });
});
