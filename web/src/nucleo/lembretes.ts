import { Registro, TipoRegistro } from './tipos';

/**
 * Lembretes de ponto esquecido para o colaborador (lógica pura, testada em lembretes.test.ts).
 * Só sugerem: nunca bloqueiam marcação. Aparecem na tela de ponto e, se a pessoa permitir, como notificação.
 */
export type TipoLembrete = 'SEM_ENTRADA' | 'INTERVALO_LONGO' | 'JORNADA_COMPLETA' | 'SEM_INTERVALO' | 'ONTEM_INCOMPLETO';

export interface Lembrete {
  tipo: TipoLembrete;
  titulo: string;
  texto: string;
}

export interface Contexto {
  /** Marcações válidas de hoje (qualquer ordem). */
  hoje: Pick<Registro, 'tipo' | 'momento' | 'desconsiderado'>[];
  agora: Date;
  /** Minuto do dia (0–1439) no fuso da empresa. */
  minutoAgora: number;
  /** Entrada prevista "HH:MM" (sem ela, 09:00). */
  entradaPrevista?: string;
  /** Hoje tem jornada (não é folga, feriado nem ausência). */
  diaDeTrabalho: boolean;
  /** Ontem ficou com marcação faltando (inconsistência). */
  ontemIncompleto: boolean;
  jornadaMin?: number;
}

export const TOLERANCIA_ENTRADA_MIN = 15;

export function lembretes(c: Contexto): Lembrete[] {
  const lista: Lembrete[] = [];
  const jornada = c.jornadaMin ?? 480;
  const validas = c.hoje.filter((r) => !r.desconsiderado).sort((a, b) => a.momento.localeCompare(b.momento));
  const ultima = validas.at(-1);
  const estado = estadoDe(ultima?.tipo);

  if (c.ontemIncompleto) {
    lista.push({ tipo: 'ONTEM_INCOMPLETO', titulo: 'Ontem ficou incompleto', texto: 'Falta alguma marcação no seu último dia. Peça um ajuste em "Meu ponto".' });
  }
  const [h, m] = (c.entradaPrevista ?? '09:00').split(':').map(Number);
  if (c.diaDeTrabalho && validas.length === 0 && c.minutoAgora > h! * 60 + m! + TOLERANCIA_ENTRADA_MIN) {
    lista.push({ tipo: 'SEM_ENTRADA', titulo: 'Você ainda não registrou a entrada', texto: 'Se já está trabalhando, registre agora. Se esqueceu mais cedo, peça um ajuste.' });
  }
  if (estado === 'ALMOCO' && ultima) {
    const min = (c.agora.getTime() - Date.parse(ultima.momento)) / 60_000;
    if (min >= 60) {
      lista.push({ tipo: 'INTERVALO_LONGO', titulo: 'Seu intervalo já passou de 1 h', texto: 'Voltou? Registre o fim do intervalo.' });
    }
  }
  if (estado === 'TRABALHANDO') {
    const trabalhado = trabalhadoAte(validas, c.agora);
    const teveIntervalo = validas.some((r) => r.tipo === 'ALMOCO_INICIO' || r.tipo === 'SAIDA');
    if (trabalhado >= jornada) {
      lista.push({ tipo: 'JORNADA_COMPLETA', titulo: 'Jornada de hoje completa', texto: 'Você já passou de 8 h. Ao sair, não esqueça de registrar a saída.' });
    } else if (!teveIntervalo && trabalhado > 6 * 60) {
      lista.push({ tipo: 'SEM_INTERVALO', titulo: 'Mais de 6 h sem intervalo', texto: 'A CLT pede pelo menos 1 h de intervalo. Registre o início quando parar.' });
    }
  }
  return lista;
}

type Estado = 'FORA' | 'TRABALHANDO' | 'ALMOCO';

function estadoDe(tipo: TipoRegistro | undefined): Estado {
  if (tipo === 'ENTRADA' || tipo === 'ALMOCO_FIM') return 'TRABALHANDO';
  if (tipo === 'ALMOCO_INICIO') return 'ALMOCO';
  return 'FORA';
}

/** Minutos trabalhados até agora, somando os trechos entre entrada/volta e intervalo/saída. */
export function trabalhadoAte(marcacoes: Pick<Registro, 'tipo' | 'momento'>[], agora: Date): number {
  let total = 0;
  let inicio: number | null = null;
  for (const r of marcacoes) {
    const t = Date.parse(r.momento);
    if (r.tipo === 'ENTRADA' || r.tipo === 'ALMOCO_FIM') inicio ??= t;
    else if (inicio !== null) {
      total += t - inicio;
      inicio = null;
    }
  }
  if (inicio !== null) total += agora.getTime() - inicio;
  return Math.floor(total / 60_000);
}
