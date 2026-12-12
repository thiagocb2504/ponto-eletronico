import { TipoRegistro } from './tipos';

/** Marcação mínima para desenhar o dia (registro do servidor ou da fila local). */
export interface MarcaDoDia {
  id: string;
  tipo: TipoRegistro;
  momento: string;
  pendente?: boolean;
  origemRh?: boolean;
  desconsiderada?: boolean;
}

export interface Segmento {
  tipo: 'trabalho' | 'intervalo';
  /** Minutos desde 00:00 no fuso da empresa. */
  inicio: number;
  fim: number;
  emAndamento: boolean;
}

export type EstadoDoDia = 'fora' | 'trabalhando' | 'intervalo' | 'encerrado';

export interface ResumoDoDia {
  segmentos: Segmento[];
  marcas: (MarcaDoDia & { minuto: number })[];
  estado: EstadoDoDia;
  /** Momento (ISO) em que o estado atual começou. */
  desde?: string;
  trabalhadoMin: number;
  intervaloMin: number;
  proxima: TipoRegistro;
  /** Trabalhando: quando a jornada completa, se não houver mais pausa. */
  previsaoSaida?: Date;
  /** Em intervalo: quando completa 1 h de almoço. */
  fimIntervaloMinimo?: Date;
}

export const PROXIMA: Record<TipoRegistro, TipoRegistro> = {
  ENTRADA: 'ALMOCO_INICIO', ALMOCO_INICIO: 'ALMOCO_FIM', ALMOCO_FIM: 'SAIDA', SAIDA: 'ENTRADA',
};

/** Minuto do dia (0–1439) de um instante, no fuso da empresa. */
export function minutoNoFuso(iso: string | Date, fuso: string): number {
  const partes = new Intl.DateTimeFormat('en-US', { timeZone: fuso, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' })
    .formatToParts(typeof iso === 'string' ? new Date(iso) : iso);
  const v = (t: string) => Number(partes.find((p) => p.type === t)?.value ?? 0);
  return v('hour') * 60 + v('minute');
}

/**
 * Reconstrói o dia a partir das marcações (mesma lógica do backend, mas só para exibir).
 * `agora` só é usado se o dia ainda estiver aberto (hoje): estende o segmento em andamento até agora.
 */
/**
 * Minuto contado a partir da meia-noite de `diaBase` (no turno noturno, a madrugada seguinte passa de 1440).
 * Sem `diaBase`, é o minuto do próprio dia.
 */
export function minutoDesde(iso: string | Date, fuso: string, diaBase?: string): number {
  const minuto = minutoNoFuso(iso, fuso);
  if (!diaBase) {
    return minuto;
  }
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: fuso }).format(typeof iso === 'string' ? new Date(iso) : iso);
  const dias = Math.round((Date.parse(dia) - Date.parse(diaBase)) / 86_400_000);
  return minuto + dias * 24 * 60;
}

export function resumirDia(marcas: readonly MarcaDoDia[], fuso: string, agora: Date | null, cargaMin = 480,
  diaBase?: string): ResumoDoDia {
  const validas = marcas.filter((m) => !m.desconsiderada).slice().sort((a, b) => a.momento.localeCompare(b.momento));
  const comMinuto = marcas.slice().sort((a, b) => a.momento.localeCompare(b.momento))
    .map((m) => ({ ...m, minuto: minutoDesde(m.momento, fuso, diaBase) }));
  const segmentos: Segmento[] = [];
  let aberto: { tipo: Segmento['tipo']; inicio: number; momento: string } | null = null;

  const fechar = (fim: number) => {
    if (aberto && fim > aberto.inicio) {
      segmentos.push({ tipo: aberto.tipo, inicio: aberto.inicio, fim, emAndamento: false });
    }
    aberto = null;
  };

  for (const m of validas) {
    const minuto = minutoDesde(m.momento, fuso, diaBase);
    const atual: { tipo: Segmento['tipo'] } | null = aberto;
    switch (m.tipo) {
      case 'ENTRADA':
      case 'ALMOCO_FIM':
        if (atual?.tipo === 'trabalho') break; // duplicada: ignora, como o backend
        fechar(minuto);
        aberto = { tipo: 'trabalho', inicio: minuto, momento: m.momento };
        break;
      case 'ALMOCO_INICIO':
      case 'SAIDA':
        if (atual?.tipo !== 'trabalho') break;
        fechar(minuto);
        // Almoço abre um intervalo; saída encerra (se houver nova entrada, o vão vira intervalo abaixo).
        aberto = m.tipo === 'ALMOCO_INICIO' ? { tipo: 'intervalo', inicio: minuto, momento: m.momento } : null;
        break;
    }
  }
  // Saída seguida de nova entrada no mesmo dia: preenche o vão como intervalo.
  for (let i = 1; i < segmentos.length; i++) {
    const a = segmentos[i - 1]!;
    const b = segmentos[i]!;
    if (a.tipo === 'trabalho' && b.tipo === 'trabalho' && b.inicio > a.fim) {
      segmentos.splice(i, 0, { tipo: 'intervalo', inicio: a.fim, fim: b.inicio, emAndamento: false });
      i++;
    }
  }

  const aindaAberto = aberto as { tipo: Segmento['tipo']; inicio: number; momento: string } | null;
  if (aindaAberto && agora) {
    const agoraMin = minutoDesde(agora, fuso, diaBase);
    if (agoraMin > aindaAberto.inicio) {
      segmentos.push({ tipo: aindaAberto.tipo, inicio: aindaAberto.inicio, fim: agoraMin, emAndamento: true });
    }
  }

  const somar = (tipo: Segmento['tipo']) => segmentos.filter((s) => s.tipo === tipo).reduce((t, s) => t + s.fim - s.inicio, 0);
  const trabalhadoMin = somar('trabalho');
  const intervaloMin = somar('intervalo');
  const ultima = validas.at(-1);
  const estado: EstadoDoDia = !ultima ? 'fora'
    : ultima.tipo === 'SAIDA' ? 'encerrado'
      : ultima.tipo === 'ALMOCO_INICIO' ? 'intervalo' : 'trabalhando';

  const resumo: ResumoDoDia = {
    segmentos, marcas: comMinuto, estado, desde: ultima?.momento, trabalhadoMin, intervaloMin,
    proxima: ultima ? PROXIMA[ultima.tipo] : 'ENTRADA',
  };
  if (agora && estado === 'trabalhando' && trabalhadoMin < cargaMin) {
    resumo.previsaoSaida = new Date(agora.getTime() + (cargaMin - trabalhadoMin) * 60_000);
  }
  if (agora && estado === 'intervalo' && ultima) {
    resumo.fimIntervaloMinimo = new Date(Date.parse(ultima.momento) + 60 * 60_000);
  }
  return resumo;
}

/** Janela de horas exibida na linha do tempo: 06h–20h, ampliada para caber todas as marcações. */
export function janelaDoDia(minutos: number[], inicioPadrao = 6 * 60, fimPadrao = 20 * 60): [number, number] {
  if (minutos.length === 0) {
    return [inicioPadrao, fimPadrao];
  }
  const inicio = Math.min(inicioPadrao, Math.floor((Math.min(...minutos) - 30) / 60) * 60);
  const fim = Math.max(fimPadrao, Math.ceil((Math.max(...minutos) + 30) / 60) * 60);
  // Até 48 h: no turno noturno a madrugada seguinte continua no mesmo dia de trabalho.
  return [Math.max(0, inicio), Math.min(48 * 60, fim)];
}

/** Iniciais e um tom estável (1–4) para o avatar. */
export function iniciais(nome = ''): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes.at(-1)![0] : '')).toUpperCase();
}

export function tomDoAvatar(chave = ''): number {
  let h = 0;
  for (const c of chave) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (h % 4) + 1;
}

/** "Bom dia", "Boa tarde" ou "Boa noite" no fuso da empresa. */
export function saudacao(agora: Date, fuso: string): string {
  const h = Math.floor(minutoNoFuso(agora, fuso) / 60);
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}
