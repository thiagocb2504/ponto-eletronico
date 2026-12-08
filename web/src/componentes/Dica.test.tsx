import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dica } from './Dica';

/** jsdom não preenche pointerType: cria o evento com ele. */
function passarMouse(el: Element, tipo: 'pointerEnter' | 'pointerLeave', pointerType = 'mouse') {
  const evento = new Event(tipo === 'pointerEnter' ? 'pointerover' : 'pointerout', { bubbles: true });
  Object.assign(evento, { pointerType });
  // React escuta pointerover/pointerout para gerar onPointerEnter/onPointerLeave.
  fireEvent(el, evento);
}

function Dois() {
  return (
    <>
      <Dica conteudo="Salvar" atalho="Ctrl+S"><button type="button">A</button></Dica>
      <Dica conteudo="Excluir" detalhe="Não dá para desfazer"><button type="button">B</button></Dica>
      <Dica conteudo="Tema escuro" rotulo><button type="button" aria-label="Tema escuro">☾</button></Dica>
    </>
  );
}

describe('Dica (tooltip)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(async () => {
    await act(async () => { vi.advanceTimersByTime(1000); });
    vi.useRealTimers();
  });

  it('abre depois do atraso com o mouse, liga aria-describedby e fecha ao sair', () => {
    render(<Dois />);
    const a = screen.getByRole('button', { name: 'A' });
    passarMouse(a, 'pointerEnter');
    expect(screen.queryByRole('tooltip')).toBeNull();

    act(() => { vi.advanceTimersByTime(130); });
    const dica = screen.getByRole('tooltip');
    expect(dica).toHaveTextContent('Salvar');
    expect(dica).toHaveTextContent('Ctrl+S');
    expect(a).toHaveAttribute('aria-describedby', dica.id);

    passarMouse(a, 'pointerLeave');
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(a).not.toHaveAttribute('aria-describedby');
  });

  it('entre vizinhos abre na hora, sem animação, e só uma fica aberta', () => {
    render(<Dois />);
    passarMouse(screen.getByRole('button', { name: 'A' }), 'pointerEnter');
    act(() => { vi.advanceTimersByTime(130); });
    passarMouse(screen.getByRole('button', { name: 'A' }), 'pointerLeave');
    passarMouse(screen.getByRole('button', { name: 'B' }), 'pointerEnter');

    const dicas = screen.getAllByRole('tooltip');
    expect(dicas).toHaveLength(1);
    expect(dicas[0]).toHaveTextContent('Excluir');
    expect(dicas[0]).toHaveTextContent('Não dá para desfazer');
    expect(dicas[0]).not.toHaveClass('animada');
  });

  it('toque não abre dica', () => {
    render(<Dois />);
    passarMouse(screen.getByRole('button', { name: 'A' }), 'pointerEnter', 'touch');
    act(() => { vi.advanceTimersByTime(500); });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('foco pelo teclado abre na hora e Esc fecha', () => {
    render(<Dois />);
    const b = screen.getByRole('button', { name: 'B' });
    act(() => { b.focus(); });
    expect(screen.getByRole('tooltip')).toHaveTextContent('Excluir');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('em botão só com ícone, a dica repete o nome e fica oculta do leitor de tela', () => {
    render(<Dois />);
    const tema = screen.getByRole('button', { name: 'Tema escuro' });
    act(() => { tema.focus(); });
    const dica = document.querySelector('[role="tooltip"]')!;
    expect(dica).toHaveAttribute('aria-hidden', 'true');
    expect(tema).not.toHaveAttribute('aria-describedby');
  });

  it('clicar fecha e não reabre até o mouse sair', () => {
    render(<Dois />);
    const a = screen.getByRole('button', { name: 'A' });
    passarMouse(a, 'pointerEnter');
    act(() => { vi.advanceTimersByTime(130); });
    fireEvent.pointerDown(a);
    expect(screen.queryByRole('tooltip')).toBeNull();
    passarMouse(a, 'pointerEnter');
    act(() => { vi.advanceTimersByTime(500); });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});
