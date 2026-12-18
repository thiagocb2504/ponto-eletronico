/**
 * Só para a DEMONSTRAÇÃO (GitHub Pages). Empresa, pessoas e histórico FICTÍCIOS, gerados no navegador do visitante
 * a cada visita (nada vai para servidor nenhum). Os nomes foram inventados; CPFs não existem aqui.
 */
import { hoje, paraInstante, somarDias } from '../nucleo/formato';
import {
  Ajuste, Ausencia, Escala, EstadoAtividade, Fechamento, Feriado, JustificativaOciosidade, OrigemProjeto, Perfil, PedidoLgpd,
  SistemaOperacional, TipoRegistro,
} from '../nucleo/tipos';

export const FUSO = 'America/Sao_Paulo';
export const SENHA_DEMO = 'demo1234';
export const PIN_DEMO = '2468';
export const SERIAL_DEMO = 'DEMO-NOTEBOOK-ANA';
export const TOKEN_DISPOSITIVO_DEMO = 'demo-token-navegador-autorizado';

export interface PessoaDemo {
  id: string;
  usuarioId: string;
  nome: string;
  email: string;
  perfil: Perfil;
  matricula: string;
  cargo: string;
  dataAdmissao: string;
  dataDesligamento?: string;
  escala: Escala;
  entradaPrevista: string;
  gestorId?: string;
  pin?: string;
  temCpf: boolean;
  pontoCelular: boolean;
  areaNome?: string;
  areaRaioM?: number;
  /** Vetores do rosto cadastrados NESTE navegador (só na demonstração; o sistema real cifra no servidor). */
  rosto?: number[][];
  rostoDesde?: string;
}

export interface RegistroDemo {
  id: string;
  colaboradorId: string;
  tipo: TipoRegistro;
  momento: string;
  recebidoEm: string;
  origem: 'AGENTE' | 'CELULAR' | 'RH';
  ajusteId?: string;
  desconsiderado: boolean;
  nsr?: number;
  offline?: boolean;
}

export interface TrechoDemo {
  id: string;
  colaboradorId: string;
  inicio: string;
  fim: string;
  estado: EstadoAtividade;
  justificativa?: JustificativaOciosidade;
  texto?: string;
}

export interface ProjetoDemo {
  id: string;
  nome: string;
  descricao?: string;
  origem: OrigemProjeto;
  idExterno?: string;
  ativo: boolean;
}

export interface AlocacaoDemo {
  colaboradorId: string;
  projetoId: string;
  inicio: string;
  fim?: string;
}

export interface DispositivoDemo {
  id: string;
  colaboradorId: string;
  sistema: SistemaOperacional;
  serial: string;
  token: string;
  ultimoHeartbeat?: string;
  ativo: boolean;
}

export interface AuditoriaDemo {
  id: number;
  usuarioId?: string;
  usuarioNome?: string;
  acao: string;
  alvo?: string;
  status?: number;
  momento: string;
  ip?: string;
}

export interface Banco {
  versao: number;
  criadoEm: string;
  empresa: { nome: string; cnpj: string; localPrestacao?: string; cnoCaepf?: string; fusoHorario: string };
  pessoas: PessoaDemo[];
  registros: RegistroDemo[];
  nsr: number;
  ajustes: Ajuste[];
  ausencias: Ausencia[];
  fechamentos: Fechamento[];
  feriados: Feriado[];
  dispositivos: DispositivoDemo[];
  trechos: TrechoDemo[];
  projetos: ProjetoDemo[];
  alocacoes: AlocacaoDemo[];
  pedidosLgpd: PedidoLgpd[];
  termosAceitos: string[];
  auditoria: AuditoriaDemo[];
}

export const VERSAO_BANCO = 3;

/** Gerador pseudoaleatório com semente: o histórico é o mesmo a cada visita no mesmo dia. */
function aleatorio(semente: number) {
  let s = semente >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

let contador = 0;
export const novoId = () => (globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${++contador}`);
const idFixo = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const PESSOAS: [string, string, Perfil, string, string?][] = [
  ['Helena Duarte', 'rh@demo.ponto', 'RH', 'Analista de RH'],
  ['Marcos Lima', 'gestor@demo.ponto', 'GESTOR', 'Coordenador de desenvolvimento'],
  ['Ana Souza', 'ana@demo.ponto', 'COLABORADOR', 'Desenvolvedora', 'gestor'],
  ['Bruno Castro', 'bruno@demo.ponto', 'COLABORADOR', 'Desenvolvedor', 'gestor'],
  ['Carla Mendes', 'carla@demo.ponto', 'COLABORADOR', 'Designer de produto', 'gestor'],
  ['Diego Rocha', 'diego@demo.ponto', 'COLABORADOR', 'Analista de suporte'],
  ['Elisa Prado', 'elisa@demo.ponto', 'COLABORADOR', 'Analista financeira'],
  ['Felipe Nunes', 'felipe@demo.ponto', 'COLABORADOR', 'Desenvolvedor', 'gestor'],
  ['Gabriela Torres', 'gabriela@demo.ponto', 'COLABORADOR', 'Atendimento ao cliente'],
];

export const PROJETOS: [string, string, OrigemProjeto, string?][] = [
  ['Portal do cliente', 'Novo portal de autoatendimento', 'GITHUB', 'empresa-demo/portal-cliente'],
  ['App de vendas', 'Aplicativo da equipe comercial', 'JIRA', 'VEN'],
  ['Migração para a nuvem', 'Saída do servidor local', 'MANUAL'],
  ['Suporte interno', 'Chamados e manutenção', 'MANUAL'],
];

const FERIADOS_2026: [string, string][] = [
  ['2026-01-01', 'Confraternização Universal'], ['2026-04-03', 'Sexta-feira Santa'], ['2026-04-21', 'Tiradentes'],
  ['2026-05-01', 'Dia do Trabalho'], ['2026-09-07', 'Independência do Brasil'], ['2026-10-12', 'Nossa Senhora Aparecida'],
  ['2026-11-02', 'Finados'], ['2026-11-15', 'Proclamação da República'], ['2026-11-20', 'Dia Nacional de Zumbi e da Consciência Negra'],
  ['2026-12-25', 'Natal'],
];

export function feriadosNacionais(ano: number): Feriado[] {
  const base = FERIADOS_2026.map(([d, nome]) => ({ data: `${ano}${d.slice(4)}`, nome, abrangencia: 'NACIONAL' as const, removivel: false }));
  // Páscoa móvel fica com a data de 2026 como aproximação (só na demonstração).
  return base;
}

const diaSemana = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();
const ehDiaUtil = (d: string, feriados: Set<string>) => diaSemana(d) >= 1 && diaSemana(d) <= 5 && !feriados.has(d);
const em = (d: string, minutos: number) => paraInstante(d, `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`, FUSO);

/** Cria a empresa fictícia com ~6 semanas de histórico até agora. */
export function criarBanco(agora = new Date()): Banco {
  const h = hoje(FUSO, agora);
  const sorte = aleatorio(Number(h.replaceAll('-', '')));
  const r = (min: number, max: number) => Math.round(min + sorte() * (max - min));
  const feriados = new Set(feriadosNacionais(Number(h.slice(0, 4))).map((f) => f.data));
  const inicioHistorico = somarDias(h, -45);

  const pessoas: PessoaDemo[] = PESSOAS.map(([nome, email, perfil, cargo], i) => ({
    id: idFixo(100 + i), usuarioId: idFixo(200 + i), nome, email, perfil, cargo,
    matricula: String(1001 + i), dataAdmissao: '2025-03-03', escala: 'PADRAO_8H_5X2', entradaPrevista: i % 3 === 0 ? '08:30' : '08:00',
    pin: PIN_DEMO, temCpf: true, pontoCelular: i === 8, areaNome: i === 8 ? 'Loja Centro' : undefined, areaRaioM: i === 8 ? 150 : undefined,
  }));
  const gestor = pessoas[1]!;
  PESSOAS.forEach(([, , , , g], i) => { if (g) pessoas[i]!.gestorId = gestor.id; });
  pessoas[6]!.escala = 'MEIO_PERIODO_6H';
  pessoas[6]!.entradaPrevista = '09:00';

  const projetos: ProjetoDemo[] = PROJETOS.map(([nome, descricao, origem, idExterno], i) => ({ id: idFixo(300 + i), nome, descricao, origem, idExterno, ativo: true }));
  const registros: RegistroDemo[] = [];
  const trechos: TrechoDemo[] = [];
  const alocacoes: AlocacaoDemo[] = [];
  let nsr = 0;
  const marcar = (colaboradorId: string, tipo: TipoRegistro, momento: string, origem: RegistroDemo['origem'] = 'AGENTE') => {
    if (Date.parse(momento) > agora.getTime()) return;
    registros.push({ id: novoId(), colaboradorId, tipo, momento, recebidoEm: momento, origem, desconsiderado: false, nsr: ++nsr });
  };

  const ana = pessoas[2]!;
  for (let d = inicioHistorico; d <= h; d = somarDias(d, 1)) {
    if (!ehDiaUtil(d, feriados)) continue;
    pessoas.forEach((p, i) => {
      if (p.perfil === 'RH') return; // o RH da demonstração não bate ponto
      if (d === h && p.id === ana.id) return; // hoje a Ana bate o ponto pela mão de quem visita
      if (d === somarDias(h, -9) && i === 5) return; // uma falta para aparecer no espelho
      const meio = p.escala === 'MEIO_PERIODO_6H';
      const [hh, mm] = p.entradaPrevista.split(':').map(Number);
      const prevista = hh! * 60 + mm!;
      const atrasado = sorte() < 0.08;
      const entrada = prevista + (atrasado ? r(8, 25) : r(-12, 4));
      if (meio) {
        const saida = entrada + 360 + r(-5, 10);
        marcar(p.id, 'ENTRADA', em(d, entrada));
        marcar(p.id, 'SAIDA', em(d, saida));
        gerarAtividade(p.id, d, [[entrada, saida]]);
        return;
      }
      const almoco = 12 * 60 + r(-20, 25);
      const volta = almoco + r(58, 72);
      const extra = sorte() < 0.15 ? r(30, 95) : 0;
      const saida = entrada + 480 + (volta - almoco) + r(-6, 8) + extra;
      marcar(p.id, 'ENTRADA', em(d, entrada), i === 8 ? 'CELULAR' : 'AGENTE');
      marcar(p.id, 'ALMOCO_INICIO', em(d, almoco), i === 8 ? 'CELULAR' : 'AGENTE');
      marcar(p.id, 'ALMOCO_FIM', em(d, volta), i === 8 ? 'CELULAR' : 'AGENTE');
      const esqueceuSaida = d === somarDias(h, -6) && i === 3;
      if (!esqueceuSaida) marcar(p.id, 'SAIDA', em(d, saida), i === 8 ? 'CELULAR' : 'AGENTE');
      if (i !== 8) gerarAtividade(p.id, d, [[entrada, almoco], [volta, esqueceuSaida ? 17 * 60 : saida]]);
    });
  }

  function gerarAtividade(colaboradorId: string, d: string, periodos: [number, number][]) {
    for (const [ini, fim] of periodos) {
      let t = ini;
      while (t < fim) {
        const ativo = r(25, 95);
        const fimAtivo = Math.min(fim, t + ativo);
        if (Date.parse(em(d, fimAtivo)) > agora.getTime()) return;
        trechos.push({ id: novoId(), colaboradorId, inicio: em(d, t), fim: em(d, fimAtivo), estado: 'ATIVO' });
        t = fimAtivo;
        if (t >= fim) break;
        const longo = sorte() < 0.07;
        const ocioso = longo ? r(27, 48) : r(2, 14);
        const fimOcioso = Math.min(fim, t + ocioso);
        if (Date.parse(em(d, fimOcioso)) > agora.getTime()) return;
        const justificado = longo && sorte() < 0.55;
        trechos.push({
          id: novoId(), colaboradorId, inicio: em(d, t), fim: em(d, fimOcioso), estado: 'OCIOSO',
          justificativa: justificado ? (['REUNIAO', 'CHAMADA', 'REUNIAO', 'PAUSA'] as const)[r(0, 3)] : undefined,
          texto: justificado ? 'Alinhamento com o time' : undefined,
        });
        t = fimOcioso;
      }
    }
  }

  // Alocação: cada pessoa fica num projeto e troca de vez em quando.
  pessoas.filter((p) => p.perfil !== 'RH').forEach((p, i) => {
    let d = inicioHistorico;
    let projeto = i % projetos.length;
    while (d <= h) {
      const fim = somarDias(d, r(5, 12));
      const aberta = fim > h;
      if (p.id === ana.id && aberta) break; // a Ana escolhe o projeto na tela de ponto
      alocacoes.push({ colaboradorId: p.id, projetoId: projetos[projeto]!.id, inicio: em(d, 7 * 60), fim: aberta ? undefined : em(fim, 7 * 60) });
      d = fim;
      projeto = (projeto + r(1, 2)) % (projetos.length);
    }
  });

  const momentoPassado = (dias: number, min: number) => em(somarDias(h, -dias), min);
  const bruno = pessoas[3]!;
  const carla = pessoas[4]!;
  const ajustes: Ajuste[] = [
    { id: novoId(), colaboradorId: bruno.id, tipo: 'INCLUSAO', novoTipo: 'SAIDA', novoMomento: momentoPassado(6, 17 * 60 + 40),
      justificativa: 'Esqueci de registrar a saída, saí às 17h40.', status: 'PENDENTE', solicitadoEm: momentoPassado(5, 9 * 60) },
    { id: novoId(), colaboradorId: carla.id, tipo: 'INCLUSAO', novoTipo: 'ENTRADA', novoMomento: momentoPassado(15, 8 * 60),
      justificativa: 'Fiquei sem internet na chegada.', status: 'APROVADO', solicitadoEm: momentoPassado(14, 10 * 60),
      decididoPor: gestor.nome, decididoEm: momentoPassado(14, 11 * 60), motivoDecisao: 'Confirmado com a equipe.' },
  ];
  const ausencias: Ausencia[] = [
    { id: novoId(), colaboradorId: carla.id, tipo: 'FERIAS', inicio: somarDias(h, 20), fim: somarDias(h, 34), motivo: 'Férias de fim de ano',
      status: 'PENDENTE', solicitadoEm: momentoPassado(2, 14 * 60) },
    { id: novoId(), colaboradorId: pessoas[5]!.id, tipo: 'ATESTADO', inicio: somarDias(h, -9), fim: somarDias(h, -9), motivo: 'Consulta médica',
      status: 'APROVADA', solicitadoEm: momentoPassado(8, 9 * 60), decididoPor: pessoas[0]!.nome, decididoEm: momentoPassado(8, 10 * 60) },
  ];
  const dispositivos: DispositivoDemo[] = pessoas.filter((p) => p.perfil !== 'RH' && !p.pontoCelular).map((p, i) => ({
    id: idFixo(400 + i), colaboradorId: p.id, sistema: i % 2 ? 'UBUNTU' : 'WINDOWS', serial: p.id === ana.id ? SERIAL_DEMO : `NB-${1001 + i}`,
    token: p.id === ana.id ? TOKEN_DISPOSITIVO_DEMO : novoId(), ativo: true,
    ultimoHeartbeat: new Date(agora.getTime() - (i % 3) * 60_000).toISOString(),
  }));
  const pedidosLgpd: PedidoLgpd[] = [{
    id: novoId(), usuarioId: pessoas[6]!.usuarioId, nome: pessoas[6]!.nome, tipo: 'ACESSO', descricao: 'Quero uma cópia dos meus dados de ponto.',
    situacao: 'ABERTA', criadaEm: momentoPassado(3, 10 * 60), prazo: somarDias(h, 12),
  }];

  return {
    versao: VERSAO_BANCO, criadoEm: agora.toISOString(),
    empresa: { nome: 'Empresa Demonstração Ltda.', cnpj: '11222333000181', localPrestacao: 'Rua Fictícia, 100 - Centro, São Paulo/SP', fusoHorario: FUSO },
    pessoas, registros, nsr, ajustes, ausencias, fechamentos: [], feriados: [], dispositivos, trechos, projetos, alocacoes, pedidosLgpd,
    termosAceitos: pessoas.filter((p) => p.id !== ana.id).map((p) => p.usuarioId), auditoria: [],
  };
}
