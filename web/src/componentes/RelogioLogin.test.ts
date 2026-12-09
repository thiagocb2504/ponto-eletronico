import { describe, expect, it } from 'vitest';
import { partesDaHora } from './RelogioLogin';

describe('relógio do login', () => {
  it('mostra a hora no fuso da empresa, não no do computador', () => {
    const instante = new Date('2026-12-08T13:05:09Z');
    const sp = partesDaHora(instante, 'America/Sao_Paulo');
    expect([sp.hh, sp.mm, sp.ss]).toEqual(['10', '05', '09']);
    expect(sp.data).toBe('Terça-feira, 8 de dezembro');
    expect(partesDaHora(instante, 'America/Manaus').hh).toBe('09');
  });

  it('meia-noite é 00, não 24', () => {
    expect(partesDaHora(new Date('2026-12-09T03:00:00Z'), 'America/Sao_Paulo').hh).toBe('00');
  });
});
