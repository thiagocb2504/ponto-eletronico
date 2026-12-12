import { describe, expect, it } from 'vitest';
import { janelaDoDia, minutoDesde, resumirDia } from './dia';
import { distanciaMetros } from './localizacao';

const SP = 'America/Sao_Paulo';
const em = (dataHora: string) => new Date(`${dataHora}-03:00`).toISOString();

describe('turno noturno (ADR 0018)', () => {
  it('conta a madrugada seguinte depois de 24h a partir do dia base', () => {
    expect(minutoDesde(em('2026-12-07T22:00:00'), SP, '2026-12-07')).toBe(22 * 60);
    expect(minutoDesde(em('2026-12-08T02:00:00'), SP, '2026-12-07')).toBe(26 * 60);
    expect(minutoDesde(em('2026-12-08T02:00:00'), SP)).toBe(2 * 60);
  });

  it('resume o turno das 22h às 6h como um dia só', () => {
    const marcas = [
      { id: '1', tipo: 'ENTRADA' as const, momento: em('2026-12-07T22:00:00') },
      { id: '2', tipo: 'ALMOCO_INICIO' as const, momento: em('2026-12-08T02:00:00') },
      { id: '3', tipo: 'ALMOCO_FIM' as const, momento: em('2026-12-08T03:00:00') },
      { id: '4', tipo: 'SAIDA' as const, momento: em('2026-12-08T06:00:00') },
    ];
    const r = resumirDia(marcas, SP, null, 480, '2026-12-07');
    expect(r.trabalhadoMin).toBe(7 * 60); // relógio; a hora reduzida é calculada no servidor
    expect(r.intervaloMin).toBe(60);
    expect(r.estado).toBe('encerrado');
    expect(janelaDoDia(r.marcas.map((m) => m.minuto))).toEqual([6 * 60, 31 * 60]);
  });
});

describe('distância até a área do celular (ADR 0020)', () => {
  it('mede em metros pela fórmula de haversine', () => {
    const d = distanciaMetros({ latitude: -23.5613, longitude: -46.6565 }, { latitude: -22.906, longitude: -43.172 });
    expect(d / 1000).toBeGreaterThan(355);
    expect(d / 1000).toBeLessThan(365);
    expect(distanciaMetros({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 0 })).toBe(0);
  });
});
