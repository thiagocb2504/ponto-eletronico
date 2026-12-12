import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Seletor } from './Seletor';
import { OPCOES_SISTEMA } from './sistemas';

function Exemplo({ comBusca = false }: { comBusca?: boolean }) {
  const [v, setV] = useState('WINDOWS');
  return <><Seletor rotulo="Sistema" valor={v} opcoes={OPCOES_SISTEMA} aoMudar={setV} comBusca={comBusca} /><output>{v}</output></>;
}

describe('seletor do sistema (no lugar do select nativo)', () => {
  it('abre a lista agrupada e escolhe com o mouse', () => {
    render(<Exemplo />);
    const botao = screen.getByRole('button', { name: /Sistema Windows 11/ });
    expect(botao).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(botao);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(10);
    expect(screen.getByRole('option', { name: /Windows 11/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('option', { name: /macOS/ }));
    expect(document.querySelector('output')).toHaveTextContent('MACOS');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('funciona só com o teclado: setas, inicial, Enter e Esc', () => {
    render(<Exemplo />);
    const botao = screen.getByRole('button', { name: /Sistema/ });
    fireEvent.keyDown(botao, { key: 'ArrowDown' });
    const lista = screen.getByRole('listbox');
    fireEvent.keyDown(lista, { key: 'ArrowDown' });
    fireEvent.keyDown(lista, { key: 'Enter' });
    expect(document.querySelector('output')).toHaveTextContent('WINDOWS_10');
    fireEvent.keyDown(botao, { key: 'Enter' });
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'f' });
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Enter' });
    expect(document.querySelector('output')).toHaveTextContent('FEDORA');
    fireEvent.keyDown(botao, { key: 'Enter' });
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('com busca, filtra ignorando acentos', () => {
    render(<Exemplo comBusca />);
    fireEvent.click(screen.getByRole('button', { name: /Sistema/ }));
    fireEvent.change(screen.getByRole('textbox', { name: /Filtrar/ }), { target: { value: 'distribuicao' } });
    expect(screen.getAllByRole('option')).toHaveLength(1);
    fireEvent.keyDown(screen.getByRole('textbox', { name: /Filtrar/ }), { key: 'Enter' });
    expect(document.querySelector('output')).toHaveTextContent('LINUX');
  });
});
