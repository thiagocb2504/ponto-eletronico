/**
 * Só para a DEMONSTRAÇÃO (GitHub Pages, sem servidor). Versão simplificada das regras do backend
 * (backend/.../jornada/CalculadoraJornada.java): tolerâncias da CLT, intervalo mínimo, atraso, falta e extras.
 * O cálculo que vale de verdade é o do backend, coberto pelos testes Java.
 */
import { diaNoFuso, somarDias } from '../nucleo/formato';
import { JornadaDia, Ocorrencia, ResumoPeriodo, TipoDia, TipoRegistro } from '../nucleo/tipos';

export interface MarcacaoDemo {
  tipo: TipoRegistro;
  momento: string;
}

export interface DiaEspecialDemo {
  tipo: TipoDia;
  descricao: string;
  /** Abono parcial: minutos abonados; ausente = dia inteiro. */
  minutos?: number;
}

const minutos = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 60_000));

function minutoDoDia(iso: string, fuso: string): number {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: fuso, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso));
  return Number(p.find((x) => x.type === 'hour')!.value) * 60 + Number(p.find((x) => x.type === 'minute')!.value);
}

/** CLT art. 71: 1 h acima de 6 h trabalhadas, 15 min entre 4 h e 6 h. */
const intervaloMinimo = (trabalhado: number) => (trabalhado > 360 ? 60 : trabalhado > 240 ? 15 : 0);

export function calcularDia(data: string, marcas: MarcacaoDemo[], opcoes: {
  fuso: string; carga: number; diasTrabalho: number[]; entradaPrevista: string; hoje: string; agora: Date;
  especial?: DiaEspecialDemo; admissao: string;
}): JornadaDia {
  const { fuso, carga, hoje, agora, especial } = opcoes;
  const ordenadas = [...marcas].sort((a, b) => a.momento.localeCompare(b.momento));
  const ocorrencias: Ocorrencia[] = [];
  const add = (o: Ocorrencia) => { if (!ocorrencias.includes(o)) ocorrencias.push(o); };
  let trabalhado = 0;
  let intervalo = 0;
  let estado: 'FORA' | 'TRABALHANDO' | 'ALMOCO' = 'FORA';
  let inicio = '';
  let inicioAlmoco = '';
  let primeira: string | undefined;
  let ultimaSaida: string | undefined;

  for (const m of ordenadas) {
    if (estado === 'FORA') {
      if (m.tipo === 'ENTRADA') {
        if (ultimaSaida) intervalo += minutos(ultimaSaida, m.momento);
        estado = 'TRABALHANDO'; inicio = m.momento; primeira ??= m.momento;
      } else add('MARCACAO_SEM_ENTRADA');
    } else if (estado === 'TRABALHANDO') {
      if (m.tipo === 'ENTRADA') add('ENTRADA_DUPLICADA');
      else if (m.tipo === 'ALMOCO_FIM') add('ALMOCO_SEM_INICIO');
      else if (m.tipo === 'ALMOCO_INICIO') { trabalhado += minutos(inicio, m.momento); estado = 'ALMOCO'; inicioAlmoco = m.momento; }
      else { trabalhado += minutos(inicio, m.momento); estado = 'FORA'; ultimaSaida = m.momento; }
    } else {
      if (m.tipo === 'ALMOCO_FIM' || m.tipo === 'ENTRADA') {
        if (m.tipo === 'ENTRADA') add('ALMOCO_SEM_FIM');
        intervalo += minutos(inicioAlmoco, m.momento); estado = 'TRABALHANDO'; inicio = m.momento;
      } else { add('ALMOCO_SEM_FIM'); if (m.tipo === 'SAIDA') { estado = 'FORA'; ultimaSaida = m.momento; } }
    }
  }

  const ehHoje = data === hoje;
  const futuro = data > hoje;
  let parcial = false;
  if (estado !== 'FORA') {
    if (ehHoje) {
      parcial = true;
      if (estado === 'TRABALHANDO') trabalhado += minutos(inicio, agora.toISOString());
    } else add('JORNADA_SEM_SAIDA');
  }

  const diaSemana = new Date(`${data}T12:00:00Z`).getUTCDay();
  let tipoDia: TipoDia = opcoes.diasTrabalho.includes(diaSemana) ? 'TRABALHO' : 'FOLGA';
  if (data < opcoes.admissao) tipoDia = 'FORA_DO_CONTRATO';
  let previsto = tipoDia === 'TRABALHO' && !futuro && !parcial ? carga : 0;
  let abonado = 0;
  if (especial && tipoDia === 'TRABALHO') {
    if (especial.minutos) { abonado = Math.min(previsto, especial.minutos); previsto -= abonado; }
    else { tipoDia = especial.tipo; abonado = previsto; previsto = 0; }
  }

  let atraso = 0;
  if (tipoDia === 'TRABALHO' && primeira && !futuro) {
    const [h, mi] = opcoes.entradaPrevista.split(':').map(Number);
    const diff = minutoDoDia(primeira, fuso) - (h! * 60 + mi!);
    if (diff > 5) { atraso = diff; add('ATRASO'); }
  }
  if (tipoDia === 'TRABALHO' && !ordenadas.length && !futuro && !ehHoje && previsto > 0) add('FALTA');
  if (trabalhado > 0 && !parcial && intervalo < intervaloMinimo(trabalhado) && ordenadas.some((m) => m.tipo === 'ALMOCO_INICIO')) add('INTERVALO_INSUFICIENTE');
  if (tipoDia !== 'TRABALHO' && trabalhado > 0 && tipoDia === 'FOLGA') add('TRABALHO_EM_DIA_SEM_JORNADA');

  let saldo = parcial ? 0 : trabalhado - previsto;
  if (Math.abs(saldo) <= 10) saldo = 0; // tolerância diária (CLT art. 58, §1º)
  const extras = Math.max(0, saldo);
  if (extras > 120) add('HORAS_EXTRAS_ACIMA_LIMITE');

  return {
    data, tipoDia, descricaoDia: especial && tipoDia !== 'TRABALHO' ? especial.descricao : undefined, abonadoMin: abonado,
    trabalhadoMin: trabalhado, intervaloMin: intervalo, previstoMin: previsto, saldoMin: saldo, extrasMin: extras, atrasoMin: atraso,
    parcial, primeiraEntrada: primeira, ultimaSaida, ocorrencias,
  };
}

const INCONSISTENTES: Ocorrencia[] = ['ENTRADA_DUPLICADA', 'MARCACAO_SEM_ENTRADA', 'ALMOCO_SEM_INICIO', 'ALMOCO_SEM_FIM', 'JORNADA_SEM_SAIDA'];

export function calcularPeriodo(de: string, ate: string, marcas: MarcacaoDemo[], opcoes: Parameters<typeof calcularDia>[2] & {
  especiais: Map<string, DiaEspecialDemo>;
}): ResumoPeriodo {
  const porDia = new Map<string, MarcacaoDemo[]>();
  for (const m of marcas) {
    const d = diaNoFuso(m.momento, opcoes.fuso);
    porDia.set(d, [...(porDia.get(d) ?? []), m]);
  }
  const dias: JornadaDia[] = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) {
    dias.push(calcularDia(d, porDia.get(d) ?? [], { ...opcoes, especial: opcoes.especiais.get(d) }));
  }
  const soma = (f: (j: JornadaDia) => number) => dias.reduce((s, j) => s + f(j), 0);
  return {
    inicio: de, fim: ate,
    trabalhadoMin: soma((j) => j.trabalhadoMin), previstoMin: soma((j) => j.previstoMin), extrasMin: soma((j) => j.extrasMin),
    saldoMin: soma((j) => (j.parcial ? 0 : j.saldoMin)), faltas: dias.filter((j) => j.ocorrencias.includes('FALTA')).length,
    atrasos: dias.filter((j) => j.ocorrencias.includes('ATRASO')).length,
    diasComInconsistencia: dias.filter((j) => j.ocorrencias.some((o) => INCONSISTENTES.includes(o))).length,
    dias,
  };
}
