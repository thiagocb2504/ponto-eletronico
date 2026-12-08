import { JORNADA, diaCurto, diaNoFuso, diasUteisNoMes, hora, horas, paraInstante, resumoJornada, saldo, somarDias } from './formato';

describe('formato', () => {
  it('formata minutos como horas', () => {
    expect(horas(480)).toBe('8h00');
    expect(horas(65)).toBe('1h05');
    expect(horas(-15)).toBe('-0h15');
    expect(saldo(15)).toBe('+0h15');
    expect(saldo(0)).toBe('0h00');
    expect(saldo(-480)).toBe('-8h00');
  });

  it('mostra horários e agrupa dias no fuso da empresa, não no do navegador', () => {
    // 01:30 UTC de terça = 22:30 de segunda em São Paulo
    expect(hora('2026-12-08T01:30:00Z', 'America/Sao_Paulo')).toBe('22:30');
    expect(diaNoFuso('2026-12-08T01:30:00Z', 'America/Sao_Paulo')).toBe('2026-12-07');
    expect(diaNoFuso('2026-12-08T01:30:00Z', 'UTC')).toBe('2026-12-08');
  });

  it('converte data e hora digitadas no fuso da empresa para UTC', () => {
    expect(paraInstante('2026-12-07', '17:00', 'America/Sao_Paulo')).toBe('2026-12-07T20:00:00.000Z');
    expect(paraInstante('2026-12-07', '17:00', 'Europe/Lisbon')).toBe('2026-12-07T17:00:00.000Z');
    expect(paraInstante('2026-07-07', '17:00', 'Europe/Lisbon')).toBe('2026-07-07T16:00:00.000Z');
  });

  it('soma dias atravessando meses', () => {
    expect(somarDias('2026-12-01', -1)).toBe('2026-11-30');
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('mostra o dia da semana', () => {
    expect(diaCurto('2026-12-07')).toBe('seg, 07/12');
  });
});

describe('jornada 8h 5x2', () => {
  it('dá 40h semanais e 200h mensais', () => {
    expect(resumoJornada(480, '1,2,3,4,5')).toBe('8h00/dia · 5x2 · 40h semanais · 200h mensais');
    expect(JORNADA.horasMensais).toBe(JORNADA.horasSemanais * 5);
  });

  it('conta os dias úteis de cada mês (sem feriados)', () => {
    expect(diasUteisNoMes('2026-12')).toBe(23);
    expect(diasUteisNoMes('2026-02')).toBe(20);
    expect(diasUteisNoMes('2027-01')).toBe(21);
  });
});
