import { ErroHttp } from './erro-http';
import { Abrangencia, EstadoColaborador, Ocorrencia, SituacaoFechamento, StatusAusencia, TipoAusencia, TipoDia, TipoRegistro } from './tipos';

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

// ---- Fase 7 ----

export const ROTULO_AUSENCIA: Record<TipoAusencia, string> = {
  FERIAS: 'Férias',
  ATESTADO: 'Atestado',
  ABONO: 'Abono',
  LICENCA: 'Licença',
};

export const ROTULO_STATUS_AUSENCIA: Record<StatusAusencia, [string, 'alerta' | 'sucesso' | 'perigo' | 'neutro']> = {
  PENDENTE: ['Aguardando aprovação', 'alerta'],
  APROVADA: ['Aprovada', 'sucesso'],
  RECUSADA: ['Recusada', 'perigo'],
  CANCELADA: ['Cancelada', 'neutro'],
};

export const ROTULO_TIPO_DIA: Record<TipoDia, string> = {
  TRABALHO: 'Dia de trabalho',
  FOLGA: 'Folga',
  FERIADO: 'Feriado',
  FERIAS: 'Férias',
  ATESTADO: 'Atestado',
  ABONO: 'Abono',
  LICENCA: 'Licença',
  FORA_DO_CONTRATO: 'Fora do contrato',
};

export const ROTULO_SITUACAO_FECHAMENTO: Record<SituacaoFechamento, [string, 'alerta' | 'sucesso' | 'perigo' | 'neutro']> = {
  AGUARDANDO: ['Aguardando "de acordo"', 'alerta'],
  DE_ACORDO: ['De acordo', 'sucesso'],
  CONTESTADO: ['Contestado', 'perigo'],
  REABERTO: ['Reaberto', 'neutro'],
};

export const ROTULO_ABRANGENCIA: Record<Abrangencia, string> = {
  NACIONAL: 'Nacional',
  ESTADUAL: 'Estadual',
  MUNICIPAL: 'Municipal',
  EMPRESA: 'Da empresa',
  SUGESTAO: 'Sugestão',
};

/** "23/11 a 24/11/2026", ou só "23/11/2026" quando é um dia. */
export function periodo(inicio: string, fim: string): string {
  if (inicio === fim) return dataBr(inicio);
  const [a1, m1, d1] = inicio.split('-');
  const [a2, m2, d2] = fim.split('-');
  return a1 === a2 ? `${d1}/${m1} a ${d2}/${m2}/${a2}` : `${dataBr(inicio)} a ${dataBr(fim)}`;
}

/** Dias corridos entre duas datas, inclusive. */
export function diasEntre(inicio: string, fim: string): number {
  const ms = Date.parse(`${fim}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`);
  return Math.round(ms / 86_400_000) + 1;
}

/** Primeira letra maiúscula (CSS capitalize deixaria "De" maiúsculo em "Novembro de 2026"). */
export function maiuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** "novembro de 2026" a partir de AAAA-MM ou AAAA-MM-DD. */
export function nomeCompetencia(data: string): string {
  return `${nomeDoMes(data.slice(0, 7)).toLowerCase()} de ${data.slice(0, 4)}`;
}

/** Tempo de casa: "3 meses", "1 ano e 2 meses", "menos de 1 mês". */
export function tempoDeCasa(admissao: string, hojeData: string): string {
  const [a1, m1, d1] = admissao.split('-').map(Number);
  const [a2, m2, d2] = hojeData.split('-').map(Number);
  let meses = (a2! - a1!) * 12 + (m2! - m1!) - (d2! < d1! ? 1 : 0);
  if (meses < 1) return 'menos de 1 mês';
  const anos = Math.floor(meses / 12);
  meses %= 12;
  const txtMeses = meses ? `${meses} ${meses === 1 ? 'mês' : 'meses'}` : '';
  if (!anos) return txtMeses;
  return `${anos} ${anos === 1 ? 'ano' : 'anos'}${txtMeses ? ` e ${txtMeses}` : ''}`;
}

/** Mês anterior a AAAA-MM. */
export function mesAnteriorDe(anoMes: string): string {
  const [a, n] = anoMes.split('-').map(Number);
  return n === 1 ? `${a! - 1}-12` : `${a}-${String(n! - 1).padStart(2, '0')}`;
}
