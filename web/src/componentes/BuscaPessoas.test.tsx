import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BuscaPessoas, PessoaBusca, posicaoDoDestaque, sugerir } from './BuscaPessoas';

const PESSOAS: PessoaBusca[] = [
  { id: '1', nome: 'Ana Souza', matricula: '0001' },
  { id: '2', nome: 'Bruno Lima', matricula: '0002' },
  { id: '3', nome: 'Carla Andrade', matricula: '0003' },
  { id: '4', nome: 'Álvaro Reis', matricula: '1004' },
];

describe('busca de pessoas com sugestões', () => {
  it('quem começa com a letra vem primeiro, depois sobrenome, depois matrícula', () => {
    // Uma letra: só quem tem nome ou sobrenome com essa inicial.
    expect(sugerir(PESSOAS, 'a').map((p) => p.nome)).toEqual(['Álvaro Reis', 'Ana Souza', 'Carla Andrade']);
    // Duas letras ou mais: também quem só contém o trecho.
    expect(sugerir(PESSOAS, 'ar').map((p) => p.nome)).toEqual(['Álvaro Reis', 'Carla Andrade']);
    expect(sugerir(PESSOAS, 'li').map((p) => p.nome)).toEqual(['Bruno Lima']);
    expect(sugerir(PESSOAS, '100').map((p) => p.nome)).toEqual(['Álvaro Reis']);
    expect(sugerir(PESSOAS, '')).toEqual([]);
  });

  it('destaca o trecho certo, mesmo com acento', () => {
    expect(posicaoDoDestaque('Álvaro Reis', 'al')).toBe(0);
    expect(posicaoDoDestaque('Carla Andrade', 'and')).toBe(6);
    expect(posicaoDoDestaque('Bruno Lima', 'x')).toBe(-1);
  });

  it('ao digitar, mostra sugestões; Enter abre a pessoa', () => {
    const escolher = vi.fn();
    function Exemplo() {
      const [v, setV] = useState('');
      return <BuscaPessoas valor={v} aoMudar={setV} pessoas={PESSOAS} aoEscolher={escolher} />;
    }
    render(<Exemplo />);
    const campo = screen.getByRole('combobox');
    fireEvent.change(campo, { target: { value: 'b' } });
    expect(campo).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([expect.stringContaining('Bruno Lima')]);
    fireEvent.keyDown(campo, { key: 'Enter' });
    expect(escolher).toHaveBeenCalledWith(PESSOAS[1]);
    fireEvent.change(campo, { target: { value: 'zz' } });
    expect(screen.getByText('Ninguém com esse nome ou matrícula.')).toBeInTheDocument();
  });
});
