import { describe, expect, it } from 'vitest';
import { lembretes, trabalhadoAte } from './lembretes';

const dia = '2026-12-09';
const em = (hhmm: string) => `${dia}T${hhmm}:00-03:00`;
const minuto = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const ctx = (agora: string, hoje: { tipo: 'ENTRADA' | 'ALMOCO_INICIO' | 'ALMOCO_FIM' | 'SAIDA'; momento: string }[], extra = {}) => ({
  hoje: hoje.map((r) => ({ ...r, desconsiderado: false })),
  agora: new Date(em(agora)),
  minutoAgora: minuto(agora),
  diaDeTrabalho: true,
  ontemIncompleto: false,
  ...extra,
});
const tipos = (l: ReturnType<typeof lembretes>) => l.map((x) => x.tipo);

describe('lembretes de ponto esquecido', () => {
  it('sem entrada só depois da tolerância do horário previsto', () => {
    expect(tipos(lembretes(ctx('08:10', [], { entradaPrevista: '08:00' })))).toEqual([]);
    expect(tipos(lembretes(ctx('08:16', [], { entradaPrevista: '08:00' })))).toEqual(['SEM_ENTRADA']);
    expect(tipos(lembretes(ctx('09:10', [])))).toEqual([]); // sem horário previsto: 09:00 + 15 min
    expect(tipos(lembretes(ctx('11:00', [], { diaDeTrabalho: false })))).toEqual([]); // feriado, folga ou férias
  });

  it('intervalo passando de 1 h', () => {
    const marc = [{ tipo: 'ENTRADA' as const, momento: em('08:00') }, { tipo: 'ALMOCO_INICIO' as const, momento: em('12:00') }];
    expect(tipos(lembretes(ctx('12:59', marc)))).toEqual([]);
    expect(tipos(lembretes(ctx('13:01', marc)))).toEqual(['INTERVALO_LONGO']);
  });

  it('jornada completa lembra de registrar a saída', () => {
    const marc = [
      { tipo: 'ENTRADA' as const, momento: em('08:00') }, { tipo: 'ALMOCO_INICIO' as const, momento: em('12:00') },
      { tipo: 'ALMOCO_FIM' as const, momento: em('13:00') },
    ];
    expect(tipos(lembretes(ctx('16:59', marc)))).toEqual([]);
    expect(tipos(lembretes(ctx('17:00', marc)))).toEqual(['JORNADA_COMPLETA']);
    expect(tipos(lembretes(ctx('18:00', [...marc, { tipo: 'SAIDA' as const, momento: em('17:30') }])))).toEqual([]);
  });

  it('mais de 6 h sem intervalo', () => {
    expect(tipos(lembretes(ctx('14:01', [{ tipo: 'ENTRADA', momento: em('08:00') }])))).toEqual(['SEM_INTERVALO']);
  });

  it('ontem incompleto aparece primeiro', () => {
    expect(tipos(lembretes(ctx('08:16', [], { entradaPrevista: '08:00', ontemIncompleto: true })))).toEqual(['ONTEM_INCOMPLETO', 'SEM_ENTRADA']);
  });

  it('soma só os trechos trabalhados', () => {
    const marc = [{ tipo: 'ENTRADA' as const, momento: em('08:00') }, { tipo: 'ALMOCO_INICIO' as const, momento: em('12:00') },
      { tipo: 'ALMOCO_FIM' as const, momento: em('13:00') }];
    expect(trabalhadoAte(marc, new Date(em('15:30')))).toBe(390);
  });
});
