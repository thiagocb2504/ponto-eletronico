import { LIMITE_OCIOSO_MS, Segmentador } from './atividade';

const T0 = Date.parse('2026-12-14T11:00:00Z');
const min = (n: number) => T0 + n * 60_000;

describe('Segmentador (RF15: só ativo/ocioso em trechos)', () => {
  it('fecha o trecho ativo no último uso quando a pessoa fica ociosa', () => {
    const s = new Segmentador();
    expect(s.mudar('ATIVO', min(0))).toEqual([]);
    const fechados = s.mudar('OCIOSO', min(10));
    expect(fechados).toHaveLength(1);
    expect(fechados[0]).toMatchObject({ estado: 'ATIVO', inicio: new Date(min(0)).toISOString(), fim: new Date(min(10) - LIMITE_OCIOSO_MS).toISOString() });
    expect(s.atual).toEqual({ estado: 'OCIOSO', inicio: min(10) - LIMITE_OCIOSO_MS });
  });

  it('ignora o mesmo estado repetido', () => {
    const s = new Segmentador();
    s.mudar('ATIVO', min(0));
    expect(s.mudar('ATIVO', min(5))).toEqual([]);
    expect(s.atual?.inicio).toBe(min(0));
  });

  it('corta no envio periódico e continua no mesmo estado', () => {
    const s = new Segmentador();
    s.mudar('OCIOSO', min(1));
    const cortados = s.cortar(min(5));
    expect(cortados[0]).toMatchObject({ estado: 'OCIOSO', fim: new Date(min(5)).toISOString() });
    expect(s.atual).toEqual({ estado: 'OCIOSO', inicio: min(5) });
    expect(s.cortar(min(9), false)).toHaveLength(1);
    expect(s.atual).toBeNull();
  });

  it('não cria trecho sem duração nem volta no tempo', () => {
    const s = new Segmentador();
    s.mudar('ATIVO', min(0));
    // Ficou ocioso 30 s depois de começar: o ocioso começaria antes do ativo; o ativo some e o ocioso começa em 0.
    expect(s.mudar('OCIOSO', min(0) + 30_000)).toEqual([]);
    expect(s.atual).toEqual({ estado: 'OCIOSO', inicio: min(0) });
    expect(s.cortar(min(0), false)).toEqual([]);
  });

  it('cada trecho tem id próprio (reenvio idempotente)', () => {
    const s = new Segmentador();
    s.mudar('ATIVO', min(0));
    const a = s.cortar(min(5));
    const b = s.cortar(min(10));
    expect(a[0]!.id).not.toBe(b[0]!.id);
  });
});
