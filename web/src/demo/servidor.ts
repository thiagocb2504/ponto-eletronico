/**
 * Só para a DEMONSTRAÇÃO (build do GitHub Pages, `VITE_DEMO=true`). Responde às mesmas rotas da API Java, mas dentro
 * do navegador, com a empresa fictícia de demo/dados.ts guardada no localStorage de quem visita. Não entra na build
 * de produção: api.ts só importa este módulo quando `import.meta.env.VITE_DEMO` é verdadeiro.
 */
import { ErroHttp } from '../nucleo/erro-http';
import { diaNoFuso, hoje, inicioDoMes, somarDias } from '../nucleo/formato';
import {
  Ajuste, Ausencia, Colaborador, Comprovante, EscalaCatalogo, Fechamento, JustificativaOciosidade, LinhaFechamento,
  Ociosidade, Pendencia, ResumoAtividade, Sessao, StatusColaborador, TipoRegistro,
} from '../nucleo/tipos';
import {
  Banco, FUSO, PIN_DEMO, PessoaDemo, RegistroDemo, SENHA_DEMO, TrechoDemo, VERSAO_BANCO, criarBanco, feriadosNacionais, novoId,
} from './dados';
import { DiaEspecialDemo, calcularPeriodo } from './jornada';

const CHAVE = 'ponto.demo.banco';
const VERSAO_TERMOS = '2026-12';

// ---------------------------------------------------------------- estado

let banco: Banco = carregar();

function carregar(): Banco {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Banco | null;
    // Um histórico por dia: no dia seguinte a demonstração recomeça com "hoje" atualizado.
    if (salvo && salvo.versao === VERSAO_BANCO && hoje(FUSO, new Date(salvo.criadoEm)) === hoje(FUSO)) return salvo;
  } catch { /* recria */ }
  const novo = criarBanco();
  localStorage.setItem(CHAVE, JSON.stringify(novo));
  return novo;
}

function salvar(): void {
  localStorage.setItem(CHAVE, JSON.stringify(banco));
}

/** Volta a empresa fictícia ao estado inicial (botão "Recomeçar a demonstração"). */
export function reiniciarDemo(): void {
  localStorage.removeItem(CHAVE);
  banco = carregar();
}

// ---------------------------------------------------------------- utilidades

const erro = (status: number, detalhe: string) => new ErroHttp(status, detalhe);
const agora = () => new Date();
const h = () => hoje(FUSO);
const pessoa = (id: string) => banco.pessoas.find((p) => p.id === id);
const exigirPessoa = (id: string) => pessoa(id) ?? (() => { throw erro(404, 'Colaborador não encontrado'); })();

interface Eu { pessoa: PessoaDemo; dispositivoId?: string; celular: boolean }

function tokenPara(p: PessoaDemo, dispositivoId?: string): Sessao {
  const expira = new Date(Date.now() + 8 * 3600_000).toISOString();
  return {
    token: `demo.${p.usuarioId}.${dispositivoId ?? '-'}`, expiraEm: expira, usuarioId: p.usuarioId, empresaId: 'empresa-demo',
    perfil: p.perfil, nome: p.nome, colaboradorId: p.perfil === 'RH' ? undefined : p.id, fusoHorario: FUSO, dispositivoId,
    pontoCelular: p.pontoCelular || undefined,
  };
}

function quem(token: string | null): Eu {
  const [, usuarioId, disp] = (token ?? '').split('.');
  const p = banco.pessoas.find((x) => x.usuarioId === usuarioId);
  if (!p) throw erro(401, 'Sessão expirada');
  return { pessoa: p, dispositivoId: disp && disp !== '-' ? disp : undefined, celular: p.pontoCelular };
}

const ehRh = (eu: Eu) => eu.pessoa.perfil === 'RH';
function exigirRh(eu: Eu) { if (!ehRh(eu)) throw erro(403, 'Acesso negado'); }
function equipeDe(eu: Eu): PessoaDemo[] {
  if (ehRh(eu)) return banco.pessoas;
  if (eu.pessoa.perfil === 'GESTOR') return banco.pessoas.filter((p) => p.gestorId === eu.pessoa.id);
  throw erro(403, 'Sem acesso à equipe');
}
function exigirDaEquipe(eu: Eu, id: string): PessoaDemo {
  const p = equipeDe(eu).find((x) => x.id === id);
  if (!p) throw erro(404, 'Colaborador não encontrado');
  return p;
}
function exigirColaborador(eu: Eu): PessoaDemo {
  if (eu.pessoa.perfil === 'RH') throw erro(403, 'Esta função é do colaborador');
  return eu.pessoa;
}

const CARGA: Record<string, number> = { PADRAO_8H_5X2: 480, SEIS_POR_UM: 440, DOZE_POR_TRINTA_E_SEIS: 720, MEIO_PERIODO_6H: 360, MEIO_PERIODO_4H: 240, NOTURNO_5X2: 480 };
const DESCRICAO: Record<string, string> = {
  PADRAO_8H_5X2: '8 h por dia, segunda a sexta (5x2)', SEIS_POR_UM: '7 h 20 por dia, segunda a sábado (6x1)',
  DOZE_POR_TRINTA_E_SEIS: '12 h de trabalho por 36 h de descanso (12x36)', MEIO_PERIODO_6H: '6 h por dia, segunda a sexta',
  MEIO_PERIODO_4H: '4 h por dia, segunda a sexta', NOTURNO_5X2: 'Noturno, 22 h às 6 h com 1 h de intervalo, segunda a sexta',
};
const diasDaEscala = (e: string) => (e === 'SEIS_POR_UM' ? [1, 2, 3, 4, 5, 6] : e === 'DOZE_POR_TRINTA_E_SEIS' ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5]);

function colaboradorVisao(p: PessoaDemo): Colaborador {
  return {
    id: p.id, usuarioId: p.usuarioId, nome: p.nome, email: p.email, perfil: p.perfil, matricula: p.matricula, cargo: p.cargo,
    dataAdmissao: p.dataAdmissao, dataDesligamento: p.dataDesligamento, cargaDiariaMinutos: CARGA[p.escala]!, diasTrabalho: diasDaEscala(p.escala).join(','),
    entradaPrevista: `${p.entradaPrevista}:00`, ativo: !p.dataDesligamento, facial: !!p.rosto?.length, gestorId: p.gestorId, escala: p.escala,
    escalaDescricao: DESCRICAO[p.escala]!, temCpf: p.temCpf, pontoCelular: p.pontoCelular, areaNome: p.areaNome, areaRaioM: p.areaRaioM,
  };
}

function auditar(eu: Eu | null, acao: string, alvo?: string) {
  banco.auditoria.unshift({ id: banco.auditoria.length + 1, usuarioId: eu?.pessoa.usuarioId, usuarioNome: eu?.pessoa.nome, acao, alvo, status: 200, momento: agora().toISOString(), ip: '127.0.0.1' });
  banco.auditoria = banco.auditoria.slice(0, 300);
}

// ---------------------------------------------------------------- jornada

const intervaloUtc = (de: string, ate: string) => [Date.parse(`${de}T00:00:00-03:00`), Date.parse(`${somarDias(ate, 1)}T00:00:00-03:00`)] as const;

function registrosDe(id: string, de: string, ate: string): RegistroDemo[] {
  const [i, f] = intervaloUtc(de, ate);
  return banco.registros.filter((r) => r.colaboradorId === id && Date.parse(r.momento) >= i && Date.parse(r.momento) < f)
    .sort((a, b) => a.momento.localeCompare(b.momento));
}

function especiaisDe(id: string): Map<string, DiaEspecialDemo> {
  const mapa = new Map<string, DiaEspecialDemo>();
  for (const f of [...feriadosNacionais(Number(h().slice(0, 4))), ...banco.feriados]) mapa.set(f.data, { tipo: 'FERIADO', descricao: f.nome });
  for (const a of banco.ausencias.filter((x) => x.colaboradorId === id && x.status === 'APROVADA')) {
    for (let d = a.inicio; d <= a.fim; d = somarDias(d, 1)) mapa.set(d, { tipo: a.tipo, descricao: a.motivo, minutos: a.minutos });
  }
  return mapa;
}

function jornada(id: string, de: string, ate: string) {
  const p = exigirPessoa(id);
  const marcas = registrosDe(id, de, ate).filter((r) => !r.desconsiderado);
  return calcularPeriodo(de, ate, marcas, {
    fuso: FUSO, carga: CARGA[p.escala]!, diasTrabalho: diasDaEscala(p.escala), entradaPrevista: p.entradaPrevista, hoje: h(), agora: agora(),
    admissao: p.dataAdmissao, especiais: especiaisDe(id),
  });
}

function bancoDeHoras(id: string): number {
  return banco.fechamentos.filter((f) => f.colaboradorId === id).sort((a, b) => b.competencia.localeCompare(a.competencia))[0]?.saldoFinalMin ?? 0;
}

function registroVisao(r: RegistroDemo) {
  return { id: r.id, tipo: r.tipo, momento: r.momento, recebidoEm: r.recebidoEm, origem: r.origem, ajusteId: r.ajusteId, desconsiderado: r.desconsiderado, nsr: r.nsr };
}

function gravarRegistro(colaboradorId: string, tipo: TipoRegistro, momento: string, origem: RegistroDemo['origem'], extra: Partial<RegistroDemo> = {}): RegistroDemo {
  const r: RegistroDemo = { id: extra.id ?? novoId(), colaboradorId, tipo, momento, recebidoEm: agora().toISOString(), origem, desconsiderado: false, ...extra };
  if (origem !== 'RH') r.nsr = ++banco.nsr;
  banco.registros.push(r);
  return r;
}

// ---------------------------------------------------------------- atividade (mesma regra de jornada/Atividade.java)

function resumirAtividade(trechos: TrechoDemo[]): ResumoAtividade {
  const ordenados = [...trechos].sort((a, b) => a.inicio.localeCompare(b.inicio));
  const dias = new Map<string, { a: number; o: number; alertas: Ociosidade[] }>();
  const dia = (iso: string) => {
    const d = diaNoFuso(iso, FUSO);
    if (!dias.has(d)) dias.set(d, { a: 0, o: 0, alertas: [] });
    return dias.get(d)!;
  };
  for (const t of ordenados) {
    const min = (Date.parse(t.fim) - Date.parse(t.inicio)) / 60_000;
    if (t.estado === 'ATIVO') dia(t.inicio).a += min; else dia(t.inicio).o += min;
  }
  let atual: { inicio: string; fim: string; j?: JustificativaOciosidade; texto?: string } | null = null;
  const fechar = () => {
    if (!atual) return;
    const minutos = Math.floor((Date.parse(atual.fim) - Date.parse(atual.inicio)) / 60_000);
    if (minutos > 25) dia(atual.inicio).alertas.push({ inicio: atual.inicio, fim: atual.fim, minutos, alerta: true, justificativa: atual.j, texto: atual.texto });
    atual = null;
  };
  for (const t of ordenados) {
    if (t.estado !== 'OCIOSO') { fechar(); continue; }
    if (atual && Date.parse(t.inicio) - Date.parse(atual.fim) <= 120_000) { atual.fim = t.fim; atual.j ??= t.justificativa; atual.texto ??= t.texto; }
    else { fechar(); atual = { inicio: t.inicio, fim: t.fim, j: t.justificativa, texto: t.texto }; }
  }
  fechar();
  const lista = [...dias.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([data, v]) => ({ data, ativoMin: Math.floor(v.a), ociosoMin: Math.floor(v.o), alertas: v.alertas }));
  const ativo = lista.reduce((s, d) => s + d.ativoMin, 0);
  const ocioso = lista.reduce((s, d) => s + d.ociosoMin, 0);
  const alertas = lista.flatMap((d) => d.alertas);
  return { dias: lista, ativoMin: ativo, ociosoMin: ocioso, mediaOciosaDiaMin: lista.length ? Math.round(ocioso / lista.length) : 0,
    alertas: alertas.length, alertasPendentes: alertas.filter((a) => !a.justificativa).length };
}

function trechosDe(id: string, de: string, ate: string) {
  const [i, f] = intervaloUtc(de, ate);
  return banco.trechos.filter((t) => t.colaboradorId === id && Date.parse(t.inicio) >= i && Date.parse(t.inicio) < f);
}

// ---------------------------------------------------------------- projetos (mesma regra de jornada/Alocacoes.java)

function minutosPorProjeto(id: string, de: string, ate: string): Map<string, number> {
  const [i, f] = intervaloUtc(de, ate);
  const limite = Math.min(f, Date.now());
  const periodos: [number, number][] = [];
  let aberto: number | null = null;
  for (const r of registrosDe(id, de, ate).filter((x) => !x.desconsiderado)) {
    const t = Date.parse(r.momento);
    if (aberto !== null && t - aberto > 16 * 3600_000) aberto = null; // saída esquecida não vira tempo (igual ao backend)
    if (r.tipo === 'ENTRADA' || r.tipo === 'ALMOCO_FIM') aberto ??= t;
    else if (aberto !== null) { if (t > aberto) periodos.push([aberto, t]); aberto = null; }
  }
  if (aberto !== null && limite > aberto && limite - aberto <= 16 * 3600_000) periodos.push([aberto, limite]);
  const resultado = new Map<string, number>();
  for (const a of banco.alocacoes.filter((x) => x.colaboradorId === id)) {
    const ai = Math.max(Date.parse(a.inicio), i);
    const af = Math.min(a.fim ? Date.parse(a.fim) : limite, limite);
    for (const [pi, pf] of periodos) {
      const ini = Math.max(ai, pi);
      const fim = Math.min(af, pf);
      if (fim > ini) resultado.set(a.projetoId, (resultado.get(a.projetoId) ?? 0) + (fim - ini) / 60_000);
    }
  }
  resultado.forEach((v, k) => resultado.set(k, Math.floor(v)));
  return resultado;
}

const nomeProjeto = (id: string) => banco.projetos.find((p) => p.id === id)?.nome ?? '—';
const alocacaoAberta = (id: string) => banco.alocacoes.find((a) => a.colaboradorId === id && !a.fim);

// ---------------------------------------------------------------- status, pendências, fechamento

function status(pessoas: PessoaDemo[]): StatusColaborador[] {
  const [i] = intervaloUtc(h(), h());
  return pessoas.filter((p) => p.perfil !== 'RH' && !p.dataDesligamento).map((p) => {
    const hojeRegs = banco.registros.filter((r) => r.colaboradorId === p.id && Date.parse(r.momento) >= i && !r.desconsiderado)
      .sort((a, b) => a.momento.localeCompare(b.momento));
    const ultima = hojeRegs.at(-1);
    const estado = !ultima ? 'SEM_REGISTRO_HOJE' : ultima.tipo === 'ALMOCO_INICIO' ? 'EM_ALMOCO' : ultima.tipo === 'SAIDA' ? 'ENCERRADO' : 'TRABALHANDO';
    const disp = banco.dispositivos.find((d) => d.colaboradorId === p.id && d.ativo);
    const online = !!disp?.ultimoHeartbeat && Date.now() - Date.parse(disp.ultimoHeartbeat) < 3 * 60_000 && estado !== 'ENCERRADO' && estado !== 'SEM_REGISTRO_HOJE';
    return { colaboradorId: p.id, nome: p.nome, matricula: p.matricula, estado, ultimaMarcacao: ultima?.momento, online, ultimoHeartbeat: disp?.ultimoHeartbeat } as StatusColaborador;
  }).sort((a, b) => a.nome.localeCompare(b.nome));
}

function pendencias(pessoas: PessoaDemo[]): Pendencia[] {
  const lista: Pendencia[] = [];
  const de = somarDias(h(), -14);
  for (const p of pessoas.filter((x) => x.perfil !== 'RH')) {
    for (const d of jornada(p.id, de, h()).dias) {
      if (d.ocorrencias.includes('FALTA')) lista.push({ colaboradorId: p.id, nome: p.nome, tipo: 'FALTA', data: d.data, ocorrencias: d.ocorrencias });
      else if (d.ocorrencias.includes('JORNADA_SEM_SAIDA')) lista.push({ colaboradorId: p.id, nome: p.nome, tipo: 'DIA_INCOMPLETO', data: d.data, ocorrencias: d.ocorrencias });
    }
  }
  return lista;
}

function linhaFechamento(p: PessoaDemo, competencia: string): LinhaFechamento {
  const de = competencia;
  const fimMes = somarDias(inicioDoMes(somarDias(competencia, 32)), -1);
  const ate = fimMes > h() ? h() : fimMes;
  const r = jornada(p.id, de, ate);
  const anterior = bancoDeHoras(p.id);
  const fechamento = banco.fechamentos.find((f) => f.colaboradorId === p.id && f.competencia === competencia && f.situacao !== 'REABERTO');
  return {
    colaboradorId: p.id, nome: p.nome, matricula: p.matricula, fechamento, trabalhadoMin: r.trabalhadoMin, previstoMin: r.previstoMin,
    saldoPeriodoMin: r.saldoMin, saldoAnteriorMin: anterior, saldoFinalMin: anterior + r.saldoMin, faltas: r.faltas, atrasos: r.atrasos,
    pendencias: r.dias.filter((d) => d.ocorrencias.some((o) => ['JORNADA_SEM_SAIDA', 'ALMOCO_SEM_FIM', 'MARCACAO_SEM_ENTRADA', 'ENTRADA_DUPLICADA', 'ALMOCO_SEM_INICIO'].includes(o)))
      .map((d) => ({ data: d.data, motivo: 'Marcações incompletas' })),
  };
}

function comprovante(r: RegistroDemo): Comprovante {
  const p = exigirPessoa(r.colaboradorId);
  if (!r.nsr) throw erro(404, 'Esta marcação não tem comprovante (ajuste do RH não gera NSR)');
  return {
    registroId: r.id, nsr: r.nsr, empresaNome: banco.empresa.nome, cnpj: banco.empresa.cnpj, localPrestacao: banco.empresa.localPrestacao,
    inpi: '', colaboradorNome: p.nome, cpf: '***.***.***-**', matricula: p.matricula, tipo: r.tipo, momento: r.momento, recebidoEm: r.recebidoEm,
    origem: r.origem, fusoHorario: FUSO, codigo: r.id.slice(0, 8).toUpperCase(), hash: 'demonstração: o hash SHA-256 é calculado no servidor',
  };
}

const CATALOGO: EscalaCatalogo[] = Object.keys(CARGA).map((e) => ({
  escala: e as EscalaCatalogo['escala'], descricao: DESCRICAO[e]!, cargaDiariaMinutos: CARGA[e]!, diasSemana: diasDaEscala(e),
  porCiclo: e === 'DOZE_POR_TRINTA_E_SEIS', noturna: e === 'NOTURNO_5X2', entradaPadrao: e === 'NOTURNO_5X2' ? '22:00:00' : '08:00:00',
  horasSemanais: Math.round((CARGA[e]! * diasDaEscala(e).length) / 60), horasMensais: Math.round((CARGA[e]! * diasDaEscala(e).length * 5) / 60),
}));

// ---------------------------------------------------------------- rotas

type Params = Record<string, string>;
type Corpo = Record<string, unknown> & { [k: string]: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
type Manipulador = (ctx: { eu: () => Eu; corpo: Corpo; q: Params; p: string[] }) => unknown;

const rotas: [string, RegExp, Manipulador][] = [];
const rota = (metodo: string, caminho: string, f: Manipulador) =>
  rotas.push([metodo, new RegExp(`^${caminho.replace(/\{[^}]+}/g, '([^/]+)')}$`), f]);

// --- autenticação
rota('POST', '/api/auth/login', ({ corpo }) => {
  const p = banco.pessoas.find((x) => x.email.toLowerCase() === String(corpo.email).toLowerCase());
  if (!p || corpo.senha !== SENHA_DEMO) throw erro(401, `E-mail ou senha incorretos. Na demonstração, a senha de todos é "${SENHA_DEMO}".`);
  const disp = banco.dispositivos.find((d) => d.serial === corpo.serial && d.token === corpo.tokenDispositivo && d.colaboradorId === p.id && d.ativo);
  auditar({ pessoa: p, celular: false }, 'Login no painel');
  return tokenPara(p, disp?.id);
});
function dispositivoValido(corpo: Corpo) {
  const d = banco.dispositivos.find((x) => x.serial === corpo.serial && x.token === corpo.tokenDispositivo && x.ativo);
  if (!d) throw erro(401, 'Este navegador não está autorizado. Peça ao RH um novo link de ativação.');
  return d;
}
rota('POST', '/api/auth/dispositivo', ({ corpo }) => {
  const d = dispositivoValido(corpo);
  const p = exigirPessoa(d.colaboradorId);
  const ok = corpo.tipo === 'PIN' ? corpo.valor === p.pin : String(corpo.valor).replace(/\D/g, '').length >= 5;
  if (!ok) throw erro(401, `Credencial incorreta. Na demonstração, o PIN é ${PIN_DEMO}.`);
  auditar({ pessoa: p, celular: false }, `Login no computador por ${corpo.tipo}`);
  return tokenPara(p, d.id);
});
rota('POST', '/api/auth/primeiro-acesso', ({ corpo }) => {
  const d = dispositivoValido(corpo);
  const p = exigirPessoa(d.colaboradorId);
  if (!/^\d{4,8}$/.test(String(corpo.novoPin))) throw erro(422, 'O PIN precisa ter de 4 a 8 números');
  p.pin = String(corpo.novoPin);
  return tokenPara(p, d.id);
});
rota('POST', '/api/auth/facial', ({ corpo }) => {
  const d = dispositivoValido(corpo);
  const p = exigirPessoa(d.colaboradorId);
  if (!p.rosto?.length) throw erro(422, 'Rosto ainda não cadastrado. Entre com PIN, CPF ou RG e cadastre em "Meu acesso".');
  const v = corpo.descritor as number[];
  const dist = Math.min(...p.rosto.map((a) => Math.sqrt(a.reduce((s, x, i) => s + (x - v[i]!) ** 2, 0))));
  if (dist > 0.5) throw erro(401, 'Rosto não reconhecido. Tente de novo ou use o PIN.');
  auditar({ pessoa: p, celular: false }, 'Login pelo rosto');
  return tokenPara(p, d.id);
});

// --- equipe
rota('GET', '/api/equipe/status', ({ eu }) => status(equipeDe(eu())));
rota('GET', '/api/equipe/colaboradores', ({ eu }) => equipeDe(eu()).map(colaboradorVisao));
rota('GET', '/api/equipe/colaboradores/{id}', ({ eu, p }) => colaboradorVisao(exigirDaEquipe(eu(), p[0]!)));
rota('GET', '/api/equipe/pendencias', ({ eu }) => pendencias(equipeDe(eu())));
rota('GET', '/api/equipe/colaboradores/{id}/registros', ({ eu, p, q }) => registrosDe(exigirDaEquipe(eu(), p[0]!).id, q.de!, q.ate!).map(registroVisao));
rota('GET', '/api/equipe/colaboradores/{id}/jornada', ({ eu, p, q }) => jornada(exigirDaEquipe(eu(), p[0]!).id, q.de!, q.ate!));
rota('GET', '/api/equipe/colaboradores/{id}/ausencias', ({ eu, p }) => banco.ausencias.filter((a) => a.colaboradorId === exigirDaEquipe(eu(), p[0]!).id));
rota('GET', '/api/equipe/colaboradores/{id}/fechamentos', ({ eu, p }) => banco.fechamentos.filter((f) => f.colaboradorId === exigirDaEquipe(eu(), p[0]!).id));
rota('GET', '/api/equipe/ausencias', ({ eu, q }) => {
  const ids = new Set(equipeDe(eu()).map((x) => x.id));
  return banco.ausencias.filter((a) => ids.has(a.colaboradorId) && (!q.status || a.status === q.status));
});
rota('POST', '/api/equipe/ausencias', ({ eu, corpo }) => {
  const e = eu();
  exigirDaEquipe(e, corpo.colaboradorId);
  const a: Ausencia = { id: novoId(), colaboradorId: corpo.colaboradorId, ...corpo.ausencia, status: 'APROVADA', solicitadoEm: agora().toISOString(), decididoPor: e.pessoa.nome, decididoEm: agora().toISOString() };
  banco.ausencias.push(a);
  return a;
});
const decidirAusencia = (e: Eu, id: string, corpo: Corpo) => {
  const a = banco.ausencias.find((x) => x.id === id);
  if (!a) throw erro(404, 'Pedido não encontrado');
  exigirDaEquipe(e, a.colaboradorId);
  if (a.colaboradorId === e.pessoa.id) throw erro(403, 'Ninguém aprova o próprio pedido');
  Object.assign(a, { status: corpo.aprovado ? 'APROVADA' : 'RECUSADA', decididoPor: e.pessoa.nome, decididoEm: agora().toISOString(), motivoDecisao: corpo.motivo });
  return a;
};
rota('POST', '/api/equipe/ausencias/{id}/decisao', ({ eu, p, corpo }) => decidirAusencia(eu(), p[0]!, corpo));
rota('POST', '/api/equipe/ausencias/{id}/cancelamento', ({ eu, p }) => {
  const a = banco.ausencias.find((x) => x.id === p[0]);
  if (!a) throw erro(404, 'Pedido não encontrado');
  exigirDaEquipe(eu(), a.colaboradorId);
  a.status = 'CANCELADA';
  return a;
});
rota('GET', '/api/equipe/comprovantes/{id}', ({ eu, p }) => {
  const r = banco.registros.find((x) => x.id === p[0]);
  if (!r) throw erro(404, 'Marcação não encontrada');
  exigirDaEquipe(eu(), r.colaboradorId);
  return comprovante(r);
});
rota('GET', '/api/equipe/ajustes', ({ eu, q }) => {
  const ids = new Set(equipeDe(eu()).map((x) => x.id));
  return banco.ajustes.filter((a) => ids.has(a.colaboradorId) && (!q.status || a.status === q.status));
});
rota('POST', '/api/equipe/ajustes/{id}/decisao', ({ eu, p, corpo }) => {
  const e = eu();
  const a = banco.ajustes.find((x) => x.id === p[0]);
  if (!a) throw erro(404, 'Ajuste não encontrado');
  exigirDaEquipe(e, a.colaboradorId);
  if (a.colaboradorId === e.pessoa.id) throw erro(403, 'Ninguém aprova o próprio pedido');
  Object.assign(a, { status: corpo.aprovado ? 'APROVADO' : 'RECUSADO', decididoPor: e.pessoa.nome, decididoEm: agora().toISOString(), motivoDecisao: corpo.motivo });
  if (corpo.aprovado) {
    // O registro original nunca muda: inclusão vira registro novo de origem RH; desconsideração só marca no cálculo.
    if (a.tipo === 'INCLUSAO') gravarRegistro(a.colaboradorId, a.novoTipo!, a.novoMomento!, 'RH', { ajusteId: a.id });
    else { const r = banco.registros.find((x) => x.id === a.registroId); if (r) r.desconsiderado = true; }
  }
  auditar(e, `Ajuste ${corpo.aprovado ? 'aprovado' : 'recusado'}`, a.id);
  return a;
});
rota('GET', '/api/equipe/atividade', ({ eu, q }) => equipeDe(eu()).filter((x) => x.perfil !== 'RH').map((x) => {
  const r = resumirAtividade(trechosDe(x.id, q.de!, q.ate!));
  return { colaboradorId: x.id, nome: x.nome, matricula: x.matricula, ativoMin: r.ativoMin, ociosoMin: r.ociosoMin, mediaOciosaDiaMin: r.mediaOciosaDiaMin,
    diasMedidos: r.dias.length, alertas: r.alertas, alertasPendentes: r.alertasPendentes };
}).sort((a, b) => a.nome.localeCompare(b.nome)));
rota('GET', '/api/equipe/colaboradores/{id}/atividade', ({ eu, p, q }) => resumirAtividade(trechosDe(exigirDaEquipe(eu(), p[0]!).id, q.de!, q.ate!)));
rota('GET', '/api/equipe/alocacao', ({ eu, q }) => {
  const pessoas = equipeDe(eu()).filter((x) => x.perfil !== 'RH');
  const porProjeto = new Map<string, { colaboradorId: string; nome: string; minutos: number }[]>();
  let total = 0;
  const linhasPessoas = pessoas.map((x) => {
    const m = minutosPorProjeto(x.id, q.de!, q.ate!);
    m.forEach((min, proj) => { if (min > 0) porProjeto.set(proj, [...(porProjeto.get(proj) ?? []), { colaboradorId: x.id, nome: x.nome, minutos: min }]); });
    const soma = [...m.values()].reduce((s, v) => s + v, 0);
    total += soma;
    const aberta = alocacaoAberta(x.id);
    return { colaboradorId: x.id, nome: x.nome, matricula: x.matricula, projetoAtualId: aberta?.projetoId, projetoAtual: aberta ? nomeProjeto(aberta.projetoId) : undefined,
      minutos: soma, projetos: [...m.entries()].filter(([, v]) => v > 0).map(([projetoId, minutos]) => ({ projetoId, projeto: nomeProjeto(projetoId), minutos })).sort((a, b) => b.minutos - a.minutos) };
  }).sort((a, b) => a.nome.localeCompare(b.nome));
  const projetos = banco.projetos.filter((pr) => pr.ativo || porProjeto.has(pr.id)).map((pr) => {
    const lista = (porProjeto.get(pr.id) ?? []).sort((a, b) => b.minutos - a.minutos);
    return { projetoId: pr.id, projeto: pr.nome, origem: pr.origem, ativo: pr.ativo, minutos: lista.reduce((s, x) => s + x.minutos, 0), pessoas: lista };
  }).sort((a, b) => b.minutos - a.minutos || a.projeto.localeCompare(b.projeto));
  return { projetos, pessoas: linhasPessoas, totalMin: total };
});

// --- RH
const rh = (f: Manipulador): Manipulador => (ctx) => { exigirRh(ctx.eu()); return f(ctx); };
rota('GET', '/api/rh/empresa', rh(() => banco.empresa));
rota('PUT', '/api/rh/empresa', rh(({ corpo }) => Object.assign(banco.empresa, corpo)));
rota('GET', '/api/rh/rep/situacao', rh(() => ({
  inpiInformado: false, inpi: '', certificadoConfigurado: false, localInformado: !!banco.empresa.localPrestacao,
  colaboradoresSemCpf: banco.pessoas.filter((x) => !x.temCpf).length,
  pendencias: ['Registro do programa no INPI (demonstração)', 'Certificado ICP-Brasil para assinar AFD, AEJ e comprovantes (demonstração)'],
})));
rota('GET', '/api/rh/escalas', rh(() => CATALOGO));
rota('GET', '/api/rh/colaboradores/{id}/escalas', rh(({ p }) => {
  const x = exigirPessoa(p[0]!);
  return [{ escala: x.escala, descricao: DESCRICAO[x.escala], entradaPrevista: `${x.entradaPrevista}:00`, vigenteDesde: x.dataAdmissao }];
}));
rota('PUT', '/api/rh/colaboradores/{id}/escala', rh(({ p, corpo }) => {
  const x = exigirPessoa(p[0]!);
  x.escala = corpo.escala;
  if (corpo.entradaPrevista) x.entradaPrevista = String(corpo.entradaPrevista).slice(0, 5);
}));
rota('POST', '/api/rh/importacao/colaboradores', rh(({ corpo }) => {
  const linhas = String(corpo.csv).split(/\r?\n/).slice(1).filter((l) => l.trim());
  return { gravado: false, validas: 0, comErro: linhas.length, linhas: linhas.map((l, i) => ({ numero: i + 2, matricula: l.split(/[;,]/)[0] ?? '', nome: l.split(/[;,]/)[1] ?? '',
    situacao: 'ERRO', mensagens: ['Na demonstração, a importação por planilha só é simulada pelo servidor real.'] })) };
}));
rota('GET', '/api/rh/primeiros-passos', rh(() => [
  { chave: 'empresa', titulo: 'Dados do empregador', feita: true, detalhe: 'CNPJ e local de prestação informados' },
  { chave: 'feriados', titulo: 'Feriados locais', feita: banco.feriados.length > 0, detalhe: 'Cadastre os feriados do seu município no Calendário' },
  { chave: 'colaboradores', titulo: 'Colaboradores', feita: true, detalhe: `${banco.pessoas.length} pessoas cadastradas` },
  { chave: 'equipes', titulo: 'Equipes e gestores', feita: true, detalhe: '1 gestor com equipe' },
  { chave: 'computadores', titulo: 'Computadores autorizados', feita: true, detalhe: `${banco.dispositivos.length} navegadores autorizados` },
  { chave: 'fiscalizacao', titulo: 'Portaria 671', feita: false, detalhe: 'Falta o registro no INPI e o certificado ICP-Brasil' },
]));
rota('PUT', '/api/rh/colaboradores/{id}/celular', rh(({ p, corpo }) => {
  const x = exigirPessoa(p[0]!);
  Object.assign(x, { pontoCelular: !!corpo.liberado, areaNome: corpo.nome, areaRaioM: corpo.raioM });
}));
rota('POST', '/api/rh/feriados', rh(({ corpo }) => {
  const f = { id: novoId(), data: corpo.data, nome: corpo.nome, abrangencia: corpo.abrangencia, removivel: true };
  banco.feriados.push(f);
  return f;
}));
rota('DELETE', '/api/rh/feriados/{id}', rh(({ p }) => { banco.feriados = banco.feriados.filter((f) => f.id !== p[0]); }));
rota('GET', '/api/rh/fechamentos', rh(({ q }) => banco.pessoas.filter((x) => x.perfil !== 'RH').map((x) => linhaFechamento(x, `${q.competencia}-01`))));
rota('POST', '/api/rh/fechamentos', rh(({ corpo }) => {
  const competencia = `${corpo.competencia}-01`;
  const alvo = banco.pessoas.filter((x) => x.perfil !== 'RH' && (!(corpo.colaboradores as string[])?.length || (corpo.colaboradores as string[]).includes(x.id)));
  return alvo.map((x) => {
    const l = linhaFechamento(x, competencia);
    if (l.fechamento) return { colaboradorId: x.id, fechado: false, motivo: 'Já fechado' };
    if (somarDias(inicioDoMes(somarDias(competencia, 32)), -1) >= h()) return { colaboradorId: x.id, fechado: false, motivo: 'O mês ainda não terminou' };
    if (l.pendencias.length) return { colaboradorId: x.id, fechado: false, motivo: `${l.pendencias.length} dia(s) com marcações incompletas` };
    const f: Fechamento = { id: novoId(), colaboradorId: x.id, competencia, trabalhadoMin: l.trabalhadoMin, previstoMin: l.previstoMin, extrasMin: Math.max(0, l.saldoPeriodoMin),
      extras100Min: 0, saldoPeriodoMin: l.saldoPeriodoMin, saldoAnteriorMin: l.saldoAnteriorMin, saldoFinalMin: l.saldoFinalMin, faltas: l.faltas, atrasos: l.atrasos,
      fechadoEm: agora().toISOString(), situacao: 'AGUARDANDO' };
    banco.fechamentos.push(f);
    return { colaboradorId: x.id, fechado: true };
  });
}));
rota('POST', '/api/rh/fechamentos/{id}/reabertura', rh(({ p }) => { const f = banco.fechamentos.find((x) => x.id === p[0]); if (f) f.situacao = 'REABERTO'; }));
rota('POST', '/api/rh/colaboradores/{id}/codigo-acesso', rh(() => ({ codigo: 'DEMO-4821', expiraEm: new Date(Date.now() + 72 * 3600_000).toISOString() })));
rota('PUT', '/api/rh/colaboradores/{id}/perfil', rh(({ p, corpo }) => { exigirPessoa(p[0]!).perfil = corpo.perfil; }));
rota('PUT', '/api/rh/colaboradores/{id}/gestor', rh(({ p, corpo }) => {
  if (corpo.gestorId && exigirPessoa(corpo.gestorId).perfil !== 'GESTOR') throw erro(422, 'Só quem tem perfil de gestor pode ter equipe');
  exigirPessoa(p[0]!).gestorId = corpo.gestorId ?? undefined;
}));
rota('POST', '/api/rh/colaboradores', rh(({ corpo, eu }) => {
  if (banco.pessoas.some((x) => x.email === corpo.email || x.matricula === corpo.matricula)) throw erro(409, 'Matrícula ou e-mail já cadastrados');
  const x: PessoaDemo = { id: novoId(), usuarioId: novoId(), nome: corpo.nome, email: corpo.email, perfil: corpo.perfil ?? 'COLABORADOR', matricula: corpo.matricula,
    cargo: corpo.cargo ?? '', dataAdmissao: corpo.dataAdmissao, escala: corpo.escala ?? 'PADRAO_8H_5X2', entradaPrevista: corpo.entradaPrevista?.slice(0, 5) ?? '08:00',
    temCpf: !!corpo.cpf, pontoCelular: false };
  banco.pessoas.push(x);
  auditar(eu(), 'Colaborador cadastrado', x.nome);
  return colaboradorVisao(x);
}));
rota('PUT', '/api/rh/colaboradores/{id}/credenciais', rh(({ p, corpo }) => {
  const x = exigirPessoa(p[0]!);
  if (corpo.tipo === 'PIN') x.pin = String(corpo.valor);
  if (corpo.tipo === 'CPF') x.temCpf = true;
}));
rota('POST', '/api/rh/colaboradores/{id}/desligamento', rh(({ p, corpo }) => {
  const x = exigirPessoa(p[0]!);
  x.dataDesligamento = corpo.data;
  x.rosto = undefined; // LGPD: o template facial é eliminado no desligamento
}));
rota('DELETE', '/api/rh/colaboradores/{id}/facial', rh(({ p }) => { exigirPessoa(p[0]!).rosto = undefined; }));
rota('GET', '/api/rh/dispositivos', rh(() => banco.dispositivos.map(({ token: _t, ...d }) => d)));
rota('POST', '/api/rh/dispositivos', rh(({ corpo }) => {
  const d = { id: novoId(), colaboradorId: corpo.colaboradorId, sistema: corpo.sistema, serial: corpo.serial, token: novoId(), ativo: true };
  banco.dispositivos.push(d);
  const { token, ...dispositivo } = d;
  return { dispositivo, tokenDispositivo: token };
}));
rota('GET', '/api/rh/auditoria', rh(() => banco.auditoria));
rota('GET', '/api/rh/projetos', rh(() => [...banco.projetos].sort((a, b) => a.nome.localeCompare(b.nome))));
rota('POST', '/api/rh/projetos', rh(({ corpo }) => {
  if (banco.projetos.some((x) => x.nome.toLowerCase() === String(corpo.nome).trim().toLowerCase())) throw erro(409, 'Já existe um projeto com esse nome');
  const pr = { id: novoId(), nome: String(corpo.nome).trim(), descricao: corpo.descricao, origem: 'MANUAL' as const, ativo: true };
  banco.projetos.push(pr);
  return pr;
}));
rota('PUT', '/api/rh/projetos/{id}', rh(({ p, corpo }) => {
  const pr = banco.projetos.find((x) => x.id === p[0]);
  if (!pr) throw erro(404, 'Projeto não encontrado');
  Object.assign(pr, { nome: corpo.nome, descricao: corpo.descricao, ativo: corpo.ativo });
  return pr;
}));
rota('POST', '/api/rh/projetos/importacao', rh(() => {
  throw erro(422, 'Na demonstração não há servidor para falar com o GitHub ou o Jira. No sistema real, a lista de repositórios ou projetos é importada aqui.');
}));
rota('GET', '/api/rh/pedidos-lgpd', rh(() => banco.pedidosLgpd));
rota('POST', '/api/rh/pedidos-lgpd/{id}/resposta', rh(({ p, corpo }) => {
  const x = banco.pedidosLgpd.find((y) => y.id === p[0]);
  if (!x) throw erro(404, 'Pedido não encontrado');
  Object.assign(x, { situacao: corpo.atendida ? 'ATENDIDA' : 'RECUSADA', resposta: corpo.resposta, respondidaEm: agora().toISOString() });
  return x;
}));

// --- colaborador
rota('POST', '/api/ponto/registros', ({ eu, corpo }) => {
  const e = eu();
  const c = exigirColaborador(e);
  if (!e.dispositivoId && !c.pontoCelular) throw erro(403, 'Ponto só no computador autorizado pelo RH');
  return (corpo.registros as { id: string; tipo: TipoRegistro; momento: string; offline?: boolean }[]).map((r) => {
    if (banco.registros.some((x) => x.id === r.id)) return { id: r.id, situacao: 'DUPLICADO' };
    if (Date.parse(r.momento) > Date.now() + 120_000) return { id: r.id, situacao: 'REJEITADO', motivo: 'Horário no futuro' };
    gravarRegistro(c.id, r.tipo, r.momento, e.dispositivoId ? 'AGENTE' : 'CELULAR', { id: r.id, offline: r.offline });
    return { id: r.id, situacao: 'CRIADO' };
  });
});
rota('GET', '/api/ponto/registros', ({ eu, q }) => registrosDe(exigirColaborador(eu()).id, q.de!, q.ate!).map(registroVisao));
rota('GET', '/api/ponto/jornada', ({ eu, q }) => jornada(exigirColaborador(eu()).id, q.de!, q.ate!));
rota('GET', '/api/ponto/ajustes', ({ eu }) => banco.ajustes.filter((a) => a.colaboradorId === exigirColaborador(eu()).id).sort((a, b) => b.solicitadoEm.localeCompare(a.solicitadoEm)));
rota('POST', '/api/ponto/ajustes/inclusao', ({ eu, corpo }) => {
  const a: Ajuste = { id: novoId(), colaboradorId: exigirColaborador(eu()).id, tipo: 'INCLUSAO', novoTipo: corpo.tipo, novoMomento: corpo.momento,
    justificativa: corpo.justificativa, status: 'PENDENTE', solicitadoEm: agora().toISOString() };
  banco.ajustes.push(a);
  return a;
});
rota('POST', '/api/ponto/ajustes/desconsideracao', ({ eu, corpo }) => {
  const c = exigirColaborador(eu());
  const r = banco.registros.find((x) => x.id === corpo.registroId && x.colaboradorId === c.id);
  if (!r) throw erro(404, 'Marcação não encontrada');
  const a: Ajuste = { id: novoId(), colaboradorId: c.id, tipo: 'DESCONSIDERACAO', registroId: r.id, registroTipo: r.tipo, registroMomento: r.momento,
    justificativa: corpo.justificativa, status: 'PENDENTE', solicitadoEm: agora().toISOString() };
  banco.ajustes.push(a);
  return a;
});
rota('GET', '/api/ponto/ausencias', ({ eu }) => banco.ausencias.filter((a) => a.colaboradorId === exigirColaborador(eu()).id));
rota('POST', '/api/ponto/ausencias', ({ eu, corpo }) => {
  const a: Ausencia = { id: novoId(), colaboradorId: exigirColaborador(eu()).id, tipo: corpo.tipo, inicio: corpo.inicio, fim: corpo.fim, minutos: corpo.minutos,
    motivo: corpo.motivo, status: 'PENDENTE', solicitadoEm: agora().toISOString() };
  banco.ausencias.push(a);
  return a;
});
rota('POST', '/api/ponto/ausencias/{id}/cancelamento', ({ eu, p }) => {
  const a = banco.ausencias.find((x) => x.id === p[0] && x.colaboradorId === exigirColaborador(eu()).id);
  if (!a) throw erro(404, 'Pedido não encontrado');
  a.status = 'CANCELADA';
  return a;
});
rota('GET', '/api/ponto/fechamentos', ({ eu }) => banco.fechamentos.filter((f) => f.colaboradorId === exigirColaborador(eu()).id));
rota('POST', '/api/ponto/fechamentos/{id}/resposta', ({ eu, p, corpo }) => {
  const f = banco.fechamentos.find((x) => x.id === p[0] && x.colaboradorId === exigirColaborador(eu()).id);
  if (!f) throw erro(404, 'Fechamento não encontrado');
  Object.assign(f, { situacao: corpo.deAcordo ? 'DE_ACORDO' : 'CONTESTADO', contestacao: corpo.contestacao, respondidoEm: agora().toISOString() });
  return f;
});
rota('GET', '/api/ponto/comprovantes/{id}', ({ eu, p }) => {
  const r = banco.registros.find((x) => x.id === p[0] && x.colaboradorId === exigirColaborador(eu()).id);
  if (!r) throw erro(404, 'Marcação não encontrada');
  return comprovante(r);
});
rota('GET', '/api/ponto/acesso', ({ eu }) => {
  const c = exigirColaborador(eu());
  return { temPin: !!c.pin, bancoDeHorasMin: bancoDeHoras(c.id), entradaPrevista: `${c.entradaPrevista}:00`, escala: c.escala, escalaDescricao: DESCRICAO[c.escala],
    cargaDiariaMinutos: CARGA[c.escala], noturna: c.escala === 'NOTURNO_5X2', pontoCelular: c.pontoCelular, areaNome: c.areaNome, areaRaioM: c.areaRaioM };
});
rota('PUT', '/api/ponto/pin', ({ eu, corpo }) => {
  const c = exigirColaborador(eu());
  if (c.pin && corpo.pinAtual !== c.pin) throw erro(403, 'PIN atual incorreto');
  if (!/^\d{4,8}$/.test(String(corpo.novoPin)) || new Set(String(corpo.novoPin)).size === 1) throw erro(422, 'PIN fraco: use de 4 a 8 números, sem repetir um só');
  c.pin = String(corpo.novoPin);
});
rota('GET', '/api/ponto/calendario', ({ q }) => ({
  ano: Number(q.ano), feriados: [...feriadosNacionais(Number(q.ano)), ...banco.feriados.filter((f) => f.data.startsWith(String(q.ano)))].sort((a, b) => a.data.localeCompare(b.data)),
  sugestoes: [{ data: `${q.ano}-02-17`, nome: 'Carnaval (ponto facultativo)', abrangencia: 'SUGESTAO', removivel: false }],
}));
rota('GET', '/api/ponto/facial', ({ eu }) => {
  const c = exigirColaborador(eu());
  return { cadastrado: !!c.rosto?.length, desde: c.rostoDesde, amostras: c.rosto?.length ?? 0 };
});
rota('PUT', '/api/ponto/facial', ({ eu, corpo }) => {
  const e = eu();
  const c = exigirColaborador(e);
  if (!e.dispositivoId) throw erro(403, 'Cadastre o rosto no computador autorizado');
  if (!corpo.consentimento) throw erro(422, 'É preciso aceitar o termo de uso da biometria facial');
  c.rosto = corpo.amostras as number[][];
  c.rostoDesde = agora().toISOString();
  return { cadastrado: true, desde: c.rostoDesde, amostras: c.rosto.length };
});
rota('DELETE', '/api/ponto/facial', ({ eu }) => { exigirColaborador(eu()).rosto = undefined; });
rota('POST', '/api/ponto/atividade', ({ eu, corpo }) => {
  const e = eu();
  const c = exigirColaborador(e);
  if (!e.dispositivoId) throw erro(403, 'Atividade só no computador autorizado');
  let novos = 0;
  for (const t of corpo.trechos as TrechoDemo[]) {
    if (banco.trechos.some((x) => x.id === t.id)) continue;
    banco.trechos.push({ id: t.id, colaboradorId: c.id, inicio: t.inicio, fim: t.fim, estado: t.estado });
    novos++;
  }
  return { novos };
});
rota('GET', '/api/ponto/atividade', ({ eu, q }) => resumirAtividade(trechosDe(exigirColaborador(eu()).id, q.de!, q.ate!)));
rota('POST', '/api/ponto/atividade/justificativa', ({ eu, corpo }) => {
  const c = exigirColaborador(eu());
  if (corpo.justificativa === 'OUTRO' && !String(corpo.texto ?? '').trim()) throw erro(422, 'Explique em poucas palavras o que foi');
  const alvo = banco.trechos.filter((t) => t.colaboradorId === c.id && t.estado === 'OCIOSO' && t.inicio >= corpo.inicio && t.fim <= corpo.fim);
  if (!alvo.length) throw erro(404, 'Ociosidade não encontrada');
  alvo.forEach((t) => Object.assign(t, { justificativa: corpo.justificativa, texto: corpo.texto }));
  return resumirAtividade(trechosDe(c.id, corpo.de, corpo.ate));
});
rota('GET', '/api/ponto/projetos', ({ eu }) => { exigirColaborador(eu()); return banco.projetos.filter((x) => x.ativo).sort((a, b) => a.nome.localeCompare(b.nome)); });
rota('GET', '/api/ponto/alocacao', ({ eu, q }) => {
  const c = exigirColaborador(eu());
  const aberta = alocacaoAberta(c.id);
  const m = minutosPorProjeto(c.id, q.de!, q.ate!);
  return { atual: aberta ? banco.projetos.find((x) => x.id === aberta.projetoId) : undefined, desde: aberta?.inicio,
    periodo: [...m.entries()].filter(([, v]) => v > 0).map(([projetoId, minutos]) => ({ projetoId, projeto: nomeProjeto(projetoId), minutos })).sort((a, b) => b.minutos - a.minutos) };
});
rota('PUT', '/api/ponto/alocacao', ({ eu, corpo }) => {
  const c = exigirColaborador(eu());
  const aberta = alocacaoAberta(c.id);
  if (aberta?.projetoId === corpo.projetoId) return;
  if (aberta) aberta.fim = agora().toISOString();
  if (corpo.projetoId) banco.alocacoes.push({ colaboradorId: c.id, projetoId: corpo.projetoId, inicio: agora().toISOString() });
});
rota('POST', '/api/dispositivo/heartbeat', ({ eu }) => {
  const e = eu();
  const d = banco.dispositivos.find((x) => x.id === e.dispositivoId);
  if (d) d.ultimoHeartbeat = agora().toISOString();
  return { recebidoEm: agora().toISOString() };
});

// --- conta (LGPD)
rota('GET', '/api/conta/termos', ({ eu }) => ({ versao: VERSAO_TERMOS, aceito: banco.termosAceitos.includes(eu().pessoa.usuarioId) }));
rota('POST', '/api/conta/termos', ({ eu }) => { banco.termosAceitos.push(eu().pessoa.usuarioId); return { versao: VERSAO_TERMOS, aceito: true }; });
rota('GET', '/api/conta/pedidos-lgpd', ({ eu }) => banco.pedidosLgpd.filter((x) => x.usuarioId === eu().pessoa.usuarioId));
rota('POST', '/api/conta/pedidos-lgpd', ({ eu, corpo }) => {
  const e = eu();
  const x = { id: novoId(), usuarioId: e.pessoa.usuarioId, nome: e.pessoa.nome, tipo: corpo.tipo, descricao: corpo.descricao, situacao: 'ABERTA' as const,
    criadaEm: agora().toISOString(), prazo: somarDias(h(), 15) };
  banco.pedidosLgpd.push(x);
  return x;
});

// ---------------------------------------------------------------- entrada

/** Atende uma chamada como a API real faria (mesmos caminhos, mesmo JSON, mesmos códigos de erro). */
export async function atender(metodo: string, url: string, corpo: unknown, token: string | null): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 120)); // latência de rede, para os estados de carregamento aparecerem
  const [caminho, busca = ''] = url.split('?');
  const q = Object.fromEntries(new URLSearchParams(busca));
  for (const [m, re, f] of rotas) {
    const achou = m === metodo ? re.exec(caminho!) : null;
    if (!achou) continue;
    const resposta = f({ eu: () => quem(token), corpo: (corpo ?? {}) as Corpo, q, p: achou.slice(1).map(decodeURIComponent) });
    if (metodo !== 'GET') salvar();
    return resposta === undefined ? undefined : JSON.parse(JSON.stringify(resposta));
  }
  throw erro(404, 'Rota não existe na demonstração');
}

/** Arquivos (PDF assinado, AFD, AEJ, CSV): na demonstração, um arquivo de exemplo explicando o que viria. */
export async function baixarDemo(caminho: string, token: string | null): Promise<{ nome: string; conteudo: Blob }> {
  const e = quem(token);
  if (caminho.startsWith('/api/conta/meus-dados')) {
    const id = e.pessoa.id;
    const dados = { aviso: 'Cópia dos seus dados (demonstração: empresa e pessoas fictícias).', conta: { nome: e.pessoa.nome, email: e.pessoa.email, perfil: e.pessoa.perfil },
      marcacoes: banco.registros.filter((r) => r.colaboradorId === id).map(registroVisao), atividade: banco.trechos.filter((t) => t.colaboradorId === id),
      alocacoesEmProjetos: banco.alocacoes.filter((a) => a.colaboradorId === id).map((a) => ({ projeto: nomeProjeto(a.projetoId), inicio: a.inicio, fim: a.fim })) };
    return { nome: 'meus-dados.json', conteudo: new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }) };
  }
  if (caminho.startsWith('/api/rh/folha')) {
    exigirRh(e);
    const competencia = new URLSearchParams(caminho.split('?')[1]).get('competencia')!;
    const linhas = banco.pessoas.filter((x) => x.perfil !== 'RH').map((x) => {
      const l = linhaFechamento(x, `${competencia}-01`);
      return [x.matricula, x.nome, (l.trabalhadoMin / 60).toFixed(2), (Math.max(0, l.saldoPeriodoMin) / 60).toFixed(2), l.faltas].join(';');
    });
    return { nome: `folha-${competencia}.csv`, conteudo: new Blob([`matricula;nome;horas_trabalhadas;horas_extras;faltas\n${linhas.join('\n')}\n`], { type: 'text/csv' }) };
  }
  if (caminho.startsWith('/api/rh/importacao/modelo')) {
    return { nome: 'modelo-colaboradores.csv', conteudo: new Blob(['matricula;nome;email;cpf;admissao;escala\n1001;Nome Sobrenome;nome@empresa.com.br;;2026-01-05;PADRAO_8H_5X2\n'], { type: 'text/csv' }) };
  }
  throw erro(501, 'Na demonstração não há servidor nem certificado ICP-Brasil: o PDF assinado, o AFD e o AEJ são gerados só no sistema real.');
}
