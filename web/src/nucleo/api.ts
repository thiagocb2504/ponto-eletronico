import { ErroHttp } from './erro-http';
import { sair, tokenAtual } from './sessao';
import {
  Ajuste, Colaborador, Dispositivo, DispositivoCriado, EntradaAuditoria, EventoPonto, NavegadorAutorizado,
  NovoColaborador, Registro, ResultadoRegistro, ResumoPeriodo, Sessao, SistemaOperacional, SituacaoFacial, StatusAjuste,
  StatusColaborador, TipoCredencial, TipoRegistro,
} from './tipos';

type Params = Record<string, string | number>;

/**
 * Chamada à API. Caminhos relativos: em dev o proxy do Vite manda /api ao backend; em produção o Caddy.
 * 401 fora do login encerra a sessão.
 */
async function chamar<T>(metodo: string, caminho: string, corpo?: unknown, params?: Params): Promise<T> {
  const cabecalhos: Record<string, string> = { Accept: 'application/json' };
  const token = caminho.startsWith('/api/auth/') ? null : tokenAtual();
  if (token) {
    cabecalhos.Authorization = `Bearer ${token}`;
  }
  if (corpo !== undefined) {
    cabecalhos['Content-Type'] = 'application/json';
  }
  const url = params
    ? `${caminho}?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`
    : caminho;
  let resposta: Response;
  try {
    resposta = await fetch(url, { method: metodo, headers: cabecalhos, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  } catch {
    throw new ErroHttp(0);
  }
  if (resposta.status === 401 && !caminho.startsWith('/api/auth/')) {
    sair('expirou');
  }
  const texto = await resposta.text();
  const dados = texto ? (JSON.parse(texto) as unknown) : undefined;
  if (!resposta.ok) {
    throw new ErroHttp(resposta.status, (dados as { detail?: string } | undefined)?.detail);
  }
  return dados as T;
}

export const api = {
  login: (email: string, senha: string, nav?: NavegadorAutorizado | null) =>
    chamar<Sessao>('POST', '/api/auth/login', { email, senha, serial: nav?.serial, tokenDispositivo: nav?.token }),
  /** PIN do crachá, CPF ou RG: só num navegador autorizado. */
  loginDispositivo: (nav: NavegadorAutorizado, tipo: TipoCredencial, valor: string) =>
    chamar<Sessao>('POST', '/api/auth/dispositivo', { serial: nav.serial, tokenDispositivo: nav.token, tipo, valor }),

  // RH
  status: () => chamar<StatusColaborador[]>('GET', '/api/rh/status'),
  colaboradores: () => chamar<Colaborador[]>('GET', '/api/rh/colaboradores'),
  criarColaborador: (dados: NovoColaborador) => chamar<Colaborador>('POST', '/api/rh/colaboradores', dados),
  definirCredencial: (id: string, tipo: TipoCredencial, valor: string) =>
    chamar<void>('PUT', `/api/rh/colaboradores/${id}/credenciais`, { tipo, valor }),
  desligar: (id: string, data: string) => chamar<void>('POST', `/api/rh/colaboradores/${id}/desligamento`, { data }),
  dispositivos: () => chamar<Dispositivo[]>('GET', '/api/rh/dispositivos'),
  registrarDispositivo: (colaboradorId: string, sistema: SistemaOperacional, serial: string) =>
    chamar<DispositivoCriado>('POST', '/api/rh/dispositivos', { colaboradorId, sistema, serial }),
  registrosDe: (id: string, de: string, ate: string) =>
    chamar<Registro[]>('GET', `/api/rh/colaboradores/${id}/registros`, undefined, { de, ate }),
  jornadaDe: (id: string, de: string, ate: string) =>
    chamar<ResumoPeriodo>('GET', `/api/rh/colaboradores/${id}/jornada`, undefined, { de, ate }),
  ajustes: (status: StatusAjuste) => chamar<Ajuste[]>('GET', '/api/rh/ajustes', undefined, { status }),
  decidirAjuste: (id: string, aprovado: boolean, motivo?: string) =>
    chamar<Ajuste>('POST', `/api/rh/ajustes/${id}/decisao`, { aprovado, motivo: motivo || undefined }),
  auditoria: (de: string, ate: string, limite = 1000) =>
    chamar<EntradaAuditoria[]>('GET', '/api/rh/auditoria', undefined, { de, ate, limite }),

  // Colaborador (próprios dados)
  meusRegistros: (de: string, ate: string) => chamar<Registro[]>('GET', '/api/ponto/registros', undefined, { de, ate }),
  minhaJornada: (de: string, ate: string) => chamar<ResumoPeriodo>('GET', '/api/ponto/jornada', undefined, { de, ate }),
  meusAjustes: () => chamar<Ajuste[]>('GET', '/api/ponto/ajustes'),
  pedirInclusao: (tipo: TipoRegistro, momento: string, justificativa: string) =>
    chamar<Ajuste>('POST', '/api/ponto/ajustes/inclusao', { tipo, momento, justificativa }),
  pedirDesconsideracao: (registroId: string, justificativa: string) =>
    chamar<Ajuste>('POST', '/api/ponto/ajustes/desconsideracao', { registroId, justificativa }),

  // Navegador autorizado
  /** Só o vetor de 128 números calculado no navegador; a imagem nunca é enviada. */
  loginFacial: (nav: NavegadorAutorizado, descritor: number[]) =>
    chamar<Sessao>('POST', '/api/auth/facial', { serial: nav.serial, tokenDispositivo: nav.token, descritor }),
  facial: () => chamar<SituacaoFacial>('GET', '/api/ponto/facial'),
  cadastrarFacial: (amostras: number[][], consentimento: boolean) =>
    chamar<SituacaoFacial>('PUT', '/api/ponto/facial', { amostras, consentimento }),
  apagarFacial: () => chamar<void>('DELETE', '/api/ponto/facial'),
  rhApagarFacial: (colaboradorId: string) => chamar<void>('DELETE', `/api/rh/colaboradores/${colaboradorId}/facial`),

  registrarPonto: (eventos: readonly EventoPonto[]) =>
    chamar<ResultadoRegistro[]>('POST', '/api/ponto/registros', {
      registros: eventos.map(({ id, tipo, momento }) => ({ id, tipo, momento })),
    }),
  heartbeat: () => chamar<{ recebidoEm: string }>('POST', '/api/dispositivo/heartbeat'),
};
