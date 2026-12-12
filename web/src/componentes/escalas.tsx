import { ReactNode } from 'react';
import { IconeCalendario, IconeLua, IconeRelogio, IconeTurno } from './icones';
import { Escala } from '../nucleo/tipos';

/** Espelho de backend jornada/Escala (ADR 0018) para o seletor; o cálculo é sempre o do servidor. */
export const ESCALAS: Record<Escala, { curto: string; detalhe: string; cargaMin: number; porCiclo: boolean; noturna: boolean; icone: () => ReactNode }> = {
  PADRAO_8H_5X2: { curto: '8 h · 5x2', detalhe: 'Segunda a sexta, 40 h semanais (padrão)', cargaMin: 480, porCiclo: false, noturna: false, icone: IconeCalendario },
  SEIS_POR_UM: { curto: '7 h 20 · 6x1', detalhe: 'Segunda a sábado, 44 h semanais', cargaMin: 440, porCiclo: false, noturna: false, icone: IconeCalendario },
  DOZE_POR_TRINTA_E_SEIS: { curto: '12x36', detalhe: '12 h de plantão, 36 h de descanso', cargaMin: 720, porCiclo: true, noturna: false, icone: IconeTurno },
  MEIO_PERIODO_6H: { curto: '6 h · meio período', detalhe: 'Segunda a sexta, 30 h semanais', cargaMin: 360, porCiclo: false, noturna: false, icone: IconeRelogio },
  MEIO_PERIODO_4H: { curto: '4 h · meio período', detalhe: 'Segunda a sexta, 20 h semanais', cargaMin: 240, porCiclo: false, noturna: false, icone: IconeRelogio },
  NOTURNO_5X2: { curto: 'Noturno · 5x2', detalhe: '22 h às 6 h, hora reduzida e adicional noturno', cargaMin: 480, porCiclo: false, noturna: true, icone: IconeLua },
};

export const OPCOES_ESCALA = (Object.keys(ESCALAS) as Escala[]).map((e) => {
  const I = ESCALAS[e].icone;
  return { valor: e, rotulo: ESCALAS[e].curto, detalhe: ESCALAS[e].detalhe, icone: <I /> };
});
