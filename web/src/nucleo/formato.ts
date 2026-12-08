import { ErroHttp } from './erro-http';
import { EstadoColaborador, Ocorrencia, TipoRegistro } from './tipos';

/** 480 → "8h00"; -15 → "-0h15". */
export function horas(minutos: number): string {
  const sinal = minutos < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(minutos));
  return `${sinal}${Math.floor(abs / 60)}h${String(abs % 60).padStart(2, '0')}`;
}

/** Saldo com sinal explícito: 15 → "+0h15", 0 → "0h00". */
export function saldo(minutos: number): string {
  return minutos > 0 ? `+${horas(minutos)}` : horas(minutos);
}

/** Hora local da empresa (HH:mm), nunca a do navegador. */
export function hora(iso: string | undefined, fuso: string): string {
  if (!iso) {
    return '—';
  }
  return new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function dataHora(iso: string | undefined, fuso: string): string {
  if (!iso) {
    return '—';
  }
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: fuso, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso));
}

/** Dia (AAAA-MM-DD) de um instante no fuso da empresa. */
export function diaNoFuso(iso: string, fuso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(iso));
}

/** "2026-12-07" → "seg, 07/12". */
export function diaCurto(data: string): string {
  const [ano, mes, dia] = data.split('-').map(Number);
  const d = new Date(Date.UTC(ano!, mes! - 1, dia!));
  const semana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' }).format(d).replace('.', '');
  return `${semana}, ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}`;
}

export function dataBr(data: string | undefined): string {
  if (!data) {
    return '—';
  }
  const [ano, mes, dia] = data.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** Hoje (AAAA-MM-DD) no fuso da empresa. */
export function hoje(fuso: string, agora = new Date()): string {
  return diaNoFuso(agora.toISOString(), fuso);
}

export function somarDias(data: string, dias: number): string {
  const [ano, mes, dia] = data.split('-').map(Number);
  const d = new Date(Date.UTC(ano!, mes! - 1, dia! + dias));
  return d.toISOString().slice(0, 10);
}

export function inicioDoMes(data: string): string {
  return `${data.slice(0, 7)}-01`;
}

/**
 * Converte data e hora digitadas (no fuso da empresa) para ISO UTC.
 * Procura o deslocamento do fuso naquele instante, para funcionar com e sem horário de verão.
 */
export function paraInstante(data: string, horaMin: string, fuso: string): string {
  const [ano, mes, dia] = data.split('-').map(Number);
  const [h, m] = horaMin.split(':').map(Number);
  const comoUtc = Date.UTC(ano!, mes! - 1, dia!, h!, m!);
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: fuso, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date(comoUtc));
  const v = (t: string) => Number(partes.find((p) => p.type === t)!.value);
  const vistoNoFuso = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour'), v('minute'));
  return new Date(comoUtc - (vistoNoFuso - comoUtc)).toISOString();
}

export const ROTULO_REGISTRO: Record<TipoRegistro, string> = {
  ENTRADA: 'Entrada',
  ALMOCO_INICIO: 'Saída almoço',
  ALMOCO_FIM: 'Volta almoço',
  SAIDA: 'Saída',
};

export const ROTULO_ESTADO: Record<EstadoColaborador, string> = {
  TRABALHANDO: 'Trabalhando',
  EM_ALMOCO: 'Em almoço',
  ENCERRADO: 'Encerrou o dia',
  SEM_REGISTRO_HOJE: 'Sem registro hoje',
};

export const OCORRENCIAS: Record<Ocorrencia, { rotulo: string; inconsistencia: boolean }> = {
  ENTRADA_DUPLICADA: { rotulo: 'Entrada duplicada', inconsistencia: true },
  MARCACAO_SEM_ENTRADA: { rotulo: 'Marcação sem entrada', inconsistencia: true },
  ALMOCO_SEM_INICIO: { rotulo: 'Volta do almoço sem saída', inconsistencia: true },
  ALMOCO_SEM_FIM: { rotulo: 'Almoço sem volta', inconsistencia: true },
  JORNADA_SEM_SAIDA: { rotulo: 'Sem saída', inconsistencia: true },
  FALTA: { rotulo: 'Falta', inconsistencia: false },
  ATRASO: { rotulo: 'Atraso', inconsistencia: false },
  INTERVALO_INSUFICIENTE: { rotulo: 'Intervalo curto', inconsistencia: false },
  HORAS_EXTRAS_ACIMA_LIMITE: { rotulo: 'Extras acima de 2h', inconsistencia: false },
  INTERJORNADA_INSUFICIENTE: { rotulo: 'Descanso < 11h', inconsistencia: false },
  TRABALHO_EM_DIA_SEM_JORNADA: { rotulo: 'Trabalho em folga', inconsistencia: false },
};

/** Mensagem legível de um erro (ProblemDetail do backend ou falha de rede). */
export function mensagemDeErro(erro: unknown): string {
  if (erro instanceof ErroHttp) {
    if (erro.status === 0) {
      return 'Sem conexão com o servidor.';
    }
    if (erro.detalhe) {
      return erro.detalhe;
    }
    if (erro.status === 403) {
      return 'Você não tem permissão para isso.';
    }
    return `Erro ${erro.status} ao falar com o servidor.`;
  }
  return erro instanceof Error ? erro.message : 'Erro inesperado.';
}

// ---------- Jornada ----------

/** Jornada única de todos: 8 h por dia, escala 5x2 (segunda a sexta). Ver backend JornadaPadrao. */
export const JORNADA = {
  horasPorDia: 8,
  escala: '5x2',
  horasSemanais: 40,
  /** Convenção da CLT para o mês: 40 h × 5 semanas. Usada no valor da hora. */
  horasMensais: 200,
} as const;

/** "1,2,3,4,5" → quantos dias por semana. */
export function diasPorSemana(diasTrabalho: string): number {
  return diasTrabalho.split(',').filter(Boolean).length;
}

/** Resumo da jornada de alguém: "8h/dia · 5x2 · 40h semanais · 200h mensais". */
export function resumoJornada(cargaDiariaMinutos: number, diasTrabalho: string): string {
  const dias = diasPorSemana(diasTrabalho);
  const semanal = (cargaDiariaMinutos * dias) / 60;
  return `${horas(cargaDiariaMinutos)}/dia · ${dias}x${7 - dias} · ${semanal}h semanais · ${semanal * 5}h mensais`;
}

/**
 * Dias de trabalho de um mês (AAAA-MM) segundo os dias da semana da jornada (ISO: 1 = segunda).
 * Ainda não desconta feriados (fase 7).
 */
export function diasUteisNoMes(anoMes: string, diasTrabalho = '1,2,3,4,5'): number {
  const [ano, mes] = anoMes.split('-').map(Number);
  const dias = new Set(diasTrabalho.split(',').map(Number));
  const total = new Date(Date.UTC(ano!, mes!, 0)).getUTCDate();
  let uteis = 0;
  for (let d = 1; d <= total; d++) {
    const semana = new Date(Date.UTC(ano!, mes! - 1, d)).getUTCDay() || 7;
    if (dias.has(semana)) {
      uteis++;
    }
  }
  return uteis;
}

export function nomeDoMes(anoMes: string): string {
  const [ano, mes] = anoMes.split('-').map(Number);
  const nome = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(ano!, mes! - 1, 1)));
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}
