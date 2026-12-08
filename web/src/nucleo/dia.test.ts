import { describe, expect, it } from 'vitest';
import { iniciais, janelaDoDia, MarcaDoDia, resumirDia, saudacao, tomDoAvatar } from './dia';

const SP = 'America/Sao_Paulo';
// 07/12/2026 em São Paulo (UTC-3)
const em = (hora: string) => `2026-12-07T${hora}:00-03:00`;
const m = (tipo: MarcaDoDia['tipo'], hora: string, extra: Partial<MarcaDoDia> = {}): MarcaDoDia =>
  ({ id: `${tipo}-${hora}`, tipo, momento: new Date(em(hora)).toISOString(), ...extra });

describe('resumo do dia (linha do tempo)', () => {
  it('dia completo: dois blocos de trabalho e o almoço no meio', () => {
    const r = resumirDia([m('ENTRADA', '08:00'), m('ALMOCO_INICIO', '12:00'), m('ALMOCO_FIM', '13:00'), m('SAIDA', '17:00')], SP, null);
    expect(r.segmentos.map((s) => [s.tipo, s.inicio, s.fim])).toEqual([
      ['trabalho', 480, 720], ['intervalo', 720, 780], ['trabalho', 780, 1020],
    ]);
    expect(r.trabalhadoMin).toBe(480);
    expect(r.intervaloMin).toBe(60);
    expect(r.estado).toBe('encerrado');
    expect(r.proxima).toBe('ENTRADA');
  });

  it('trabalhando agora: estende até o momento atual e prevê a saída', () => {
    const agora = new Date(em('15:00'));
    const r = resumirDia([m('ENTRADA', '08:00'), m('ALMOCO_INICIO', '12:00'), m('ALMOCO_FIM', '13:00')], SP, agora);
    expect(r.estado).toBe('trabalhando');
    expect(r.trabalhadoMin).toBe(360);
    expect(r.segmentos.at(-1)).toMatchObject({ tipo: 'trabalho', emAndamento: true, fim: 900 });
    expect(r.previsaoSaida?.toISOString()).toBe(new Date(em('17:00')).toISOString());
    expect(r.proxima).toBe('SAIDA');
  });

  it('em almoço: diz quando completa 1 h de intervalo', () => {
    const r = resumirDia([m('ENTRADA', '08:00'), m('ALMOCO_INICIO', '12:10')], SP, new Date(em('12:30')));
    expect(r.estado).toBe('intervalo');
    expect(r.fimIntervaloMinimo?.toISOString()).toBe(new Date(em('13:10')).toISOString());
    expect(r.proxima).toBe('ALMOCO_FIM');
  });

  it('saída e nova entrada no mesmo dia viram intervalo', () => {
    const r = resumirDia([m('ENTRADA', '08:00'), m('SAIDA', '12:00'), m('ENTRADA', '13:00'), m('SAIDA', '17:00')], SP, null);
    expect(r.segmentos.map((s) => s.tipo)).toEqual(['trabalho', 'intervalo', 'trabalho']);
    expect(r.intervaloMin).toBe(60);
  });

  it('ignora marcações desconsideradas e duplicadas, mas as mantém na lista', () => {
    const r = resumirDia([m('ENTRADA', '08:00'), m('ENTRADA', '08:01', { desconsiderada: true }), m('ENTRADA', '08:02'), m('SAIDA', '12:00')], SP, null);
    expect(r.trabalhadoMin).toBe(240);
    expect(r.marcas).toHaveLength(4);
  });

  it('sem marcações: fora do expediente, próxima é a entrada', () => {
    const r = resumirDia([], SP, new Date(em('07:00')));
    expect(r).toMatchObject({ estado: 'fora', trabalhadoMin: 0, proxima: 'ENTRADA', segmentos: [] });
  });
});

describe('apoio visual', () => {
  it('janela do dia cobre 06h–20h e amplia para caber as marcações', () => {
    expect(janelaDoDia([])).toEqual([360, 1200]);
    expect(janelaDoDia([300, 1290])).toEqual([240, 1320]);
  });

  it('iniciais, tom do avatar e saudação', () => {
    expect(iniciais('Ana Souza')).toBe('AS');
    expect(iniciais('Carla')).toBe('C');
    expect(tomDoAvatar('Ana Souza')).toBe(tomDoAvatar('Ana Souza'));
    expect(saudacao(new Date(em('09:00')), SP)).toBe('Bom dia');
    expect(saudacao(new Date(em('14:00')), SP)).toBe('Boa tarde');
    expect(saudacao(new Date(em('20:00')), SP)).toBe('Boa noite');
  });
});

describe('rótulos da linha do tempo', async () => {
  const { comRotulo } = await import('../componentes/graficos');
  it('pula rótulos que colidiriam, mantendo o primeiro e o último quando cabem', () => {
    expect(comRotulo([480, 721, 782, 1020], 100)).toEqual([true, true, false, true]);
    expect(comRotulo([480, 485], 100)).toEqual([true, false]);
  });
});
