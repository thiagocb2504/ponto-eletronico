import { ErroHttp } from './erro-http';
import { sair, tokenAtual } from './sessao';
import {
  Abrangencia, Ajuste, AreaCelular, EtapaImplantacao, ResultadoImportacao, PedidoLgpd, SituacaoTermos, TipoPedidoLgpd, Ausencia, DadosEmpresa, EscalaCatalogo, NovaEscala, SituacaoRep, VigenciaEscala, CalendarioAno, CodigoGerado, Colaborador, Comprovante, Dispositivo, DispositivoCriado,
  EntradaAuditoria, EventoPonto, Fechamento, Feriado, LinhaFechamento, MeuAcesso, NavegadorAutorizado, NovoColaborador,
  Pendencia, PedidoAusencia, Perfil, Registro, ResultadoFechamento, ResultadoRegistro, ResumoPeriodo, Sessao,
  SistemaOperacional, SituacaoFacial, StatusAjuste, StatusAusencia, StatusColaborador, TipoCredencial, TipoRegistro,
  AlocacaoEquipe, AtividadeColaborador, JustificativaOciosidade, MinhaAlocacao, OrigemProjeto, Projeto, ResultadoImportacaoProjetos,
  ResumoAtividade, TrechoAtividade,
} from './tipos';

type Params = Record<string, string | number>;

/**
 * Chamada à API. Caminhos relativos: em dev o proxy do Vite manda /api ao backend; em produção o Caddy.
 * 401 fora do login encerra a sessão.
 */
async function chamar<T>(metodo: string, caminho: string, corpo?: unknown, params?: Params): Promise<T> {
  if (import.meta.env.VITE_DEMO === 'true') return chamarDemo<T>(metodo, caminho, corpo, params);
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

/**
 * Baixa um arquivo autenticado (o token vai no cabeçalho, então não dá para usar um link simples).
 * O nome vem do servidor (Content-Disposition) quando houver; devolve se o arquivo saiu assinado (X-Assinado).
 */
async function baixar(caminho: string, nome: string): Promise<{ assinado: boolean }> {
  if (import.meta.env.VITE_DEMO === 'true') {
    const { baixarDemo } = await import('../demo/servidor');
    const arquivo = await baixarDemo(caminho, tokenAtual());
    salvarArquivo(arquivo.conteudo, arquivo.nome);
    return { assinado: false };
  }
  const token = tokenAtual();
  const resposta = await fetch(caminho, { headers: token ? { Authorization: `Bearer ${token}` } : {} }).catch(() => {
    throw new ErroHttp(0);
  });
  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => undefined) as { detail?: string } | undefined;
    throw new ErroHttp(resposta.status, corpo?.detail);
  }
  const disposicao = resposta.headers.get('Content-Disposition') ?? '';
  const doServidor = /filename="?([^";]+)"?/.exec(disposicao)?.[1];
  salvarArquivo(await resposta.blob(), doServidor ?? nome);
  return { assinado: resposta.headers.get('X-Assinado') === 'true' };
}

function salvarArquivo(conteudo: Blob, nome: string): void {
  const url = URL.createObjectURL(conteudo);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Build de demonstração (GitHub Pages, sem backend): as mesmas chamadas são atendidas no navegador por
 * demo/servidor.ts, com dados fictícios. Na build normal esta função nunca roda e o módulo nem entra no pacote.
 */
async function chamarDemo<T>(metodo: string, caminho: string, corpo?: unknown, params?: Params): Promise<T> {
  const { atender } = await import('../demo/servidor');
  const url = params ? `${caminho}?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}` : caminho;
  try {
    return (await atender(metodo, url, corpo, caminho.startsWith('/api/auth/') ? null : tokenAtual())) as T;
  } catch (e) {
    if (e instanceof ErroHttp && e.status === 401 && !caminho.startsWith('/api/auth/')) sair('expirou');
    throw e;
  }
}

export const api = {
  login: (email: string, senha: string, nav?: NavegadorAutorizado | null) =>
    chamar<Sessao>('POST', '/api/auth/login', { email, senha, serial: nav?.serial, tokenDispositivo: nav?.token }),
  /** PIN do crachá, CPF ou RG: só num navegador autorizado. */
  loginDispositivo: (nav: NavegadorAutorizado, tipo: TipoCredencial, valor: string) =>
    chamar<Sessao>('POST', '/api/auth/dispositivo', { serial: nav.serial, tokenDispositivo: nav.token, tipo, valor }),

  /** Primeiro acesso: com o código do RH, a pessoa cria o próprio PIN no computador autorizado e já entra. */
  primeiroAcesso: (nav: NavegadorAutorizado, codigo: string, novoPin: string) =>
    chamar<Sessao>('POST', '/api/auth/primeiro-acesso', { serial: nav.serial, tokenDispositivo: nav.token, codigo, novoPin }),

  // Equipe (RH: empresa toda; gestor: só a própria equipe)
  status: () => chamar<StatusColaborador[]>('GET', '/api/equipe/status'),
  colaboradores: () => chamar<Colaborador[]>('GET', '/api/equipe/colaboradores'),
  colaborador: (id: string) => chamar<Colaborador>('GET', `/api/equipe/colaboradores/${id}`),
  pendencias: () => chamar<Pendencia[]>('GET', '/api/equipe/pendencias'),
  ausenciasEquipe: (status: StatusAusencia) => chamar<Ausencia[]>('GET', '/api/equipe/ausencias', undefined, { status }),
  ausenciasDe: (id: string) => chamar<Ausencia[]>('GET', `/api/equipe/colaboradores/${id}/ausencias`),
  fechamentosDe: (id: string) => chamar<Fechamento[]>('GET', `/api/equipe/colaboradores/${id}/fechamentos`),
  lancarAusencia: (colaboradorId: string, ausencia: PedidoAusencia) =>
    chamar<Ausencia>('POST', '/api/equipe/ausencias', { colaboradorId, ausencia }),
  decidirAusencia: (id: string, aprovado: boolean, motivo?: string) =>
    chamar<Ausencia>('POST', `/api/equipe/ausencias/${id}/decisao`, { aprovado, motivo: motivo || undefined }),
  cancelarAusenciaEquipe: (id: string) => chamar<Ausencia>('POST', `/api/equipe/ausencias/${id}/cancelamento`),
  comprovanteEquipe: (registroId: string) => chamar<Comprovante>('GET', `/api/equipe/comprovantes/${registroId}`),
  comprovanteEquipePdf: (registroId: string, nsr: number) =>
    baixar(`/api/equipe/comprovantes/${registroId}/pdf`, `comprovante-nsr-${nsr}.pdf`),

  // Fase 8: empregador, Portaria 671 (AFD/AEJ), escalas e ponto pelo celular (só RH)
  empresa: () => chamar<DadosEmpresa>('GET', '/api/rh/empresa'),
  atualizarEmpresa: (dados: Partial<DadosEmpresa>) => chamar<DadosEmpresa>('PUT', '/api/rh/empresa', dados),
  situacaoRep: () => chamar<SituacaoRep>('GET', '/api/rh/rep/situacao'),
  baixarAfd: (de: string, ate: string) => baixar(`/api/rh/rep/afd?de=${de}&ate=${ate}`, `AFD-${de}-${ate}.zip`),
  baixarAej: (de: string, ate: string) => baixar(`/api/rh/rep/aej?de=${de}&ate=${ate}`, `AEJ-${de}-${ate}.zip`),
  escalas: () => chamar<EscalaCatalogo[]>('GET', '/api/rh/escalas'),
  escalasDe: (id: string) => chamar<VigenciaEscala[]>('GET', `/api/rh/colaboradores/${id}/escalas`),
  definirEscala: (id: string, escala: NovaEscala) => chamar<void>('PUT', `/api/rh/colaboradores/${id}/escala`, escala),
  modeloImportacao: () => baixar('/api/rh/importacao/modelo', 'modelo-colaboradores.csv'),
  importarColaboradores: (csv: string, gravar: boolean) =>
    chamar<ResultadoImportacao>('POST', '/api/rh/importacao/colaboradores', { csv, gravar }),
  primeirosPassos: () => chamar<EtapaImplantacao[]>('GET', '/api/rh/primeiros-passos'),
  definirCelular: (id: string, area: AreaCelular) => chamar<void>('PUT', `/api/rh/colaboradores/${id}/celular`, area),

  // RH
  adicionarFeriado: (data: string, nome: string, abrangencia: Exclude<Abrangencia, 'NACIONAL' | 'SUGESTAO'>) =>
    chamar<Feriado>('POST', '/api/rh/feriados', { data, nome, abrangencia }),
  removerFeriado: (id: string) => chamar<void>('DELETE', `/api/rh/feriados/${id}`),
  painelFechamento: (competencia: string) => chamar<LinhaFechamento[]>('GET', '/api/rh/fechamentos', undefined, { competencia }),
  fechar: (competencia: string, colaboradores: string[] = []) =>
    chamar<ResultadoFechamento[]>('POST', '/api/rh/fechamentos', { competencia, colaboradores }),
  reabrir: (id: string, motivo: string) => chamar<void>('POST', `/api/rh/fechamentos/${id}/reabertura`, { motivo }),
  /** CSV da folha (com o token no cabeçalho, então baixa via fetch e vira arquivo no navegador). */
  folha: (competencia: string) => baixar(`/api/rh/folha?competencia=${competencia}`, `folha-${competencia}.csv`),
  gerarCodigoAcesso: (id: string) => chamar<CodigoGerado>('POST', `/api/rh/colaboradores/${id}/codigo-acesso`),
  definirPerfil: (id: string, perfil: Perfil) => chamar<void>('PUT', `/api/rh/colaboradores/${id}/perfil`, { perfil }),
  definirGestor: (id: string, gestorId: string | null) => chamar<void>('PUT', `/api/rh/colaboradores/${id}/gestor`, { gestorId }),
  criarColaborador: (dados: NovoColaborador) => chamar<Colaborador>('POST', '/api/rh/colaboradores', dados),
  definirCredencial: (id: string, tipo: TipoCredencial, valor: string) =>
    chamar<void>('PUT', `/api/rh/colaboradores/${id}/credenciais`, { tipo, valor }),
  desligar: (id: string, data: string) => chamar<void>('POST', `/api/rh/colaboradores/${id}/desligamento`, { data }),
  dispositivos: () => chamar<Dispositivo[]>('GET', '/api/rh/dispositivos'),
  registrarDispositivo: (colaboradorId: string, sistema: SistemaOperacional, serial: string) =>
    chamar<DispositivoCriado>('POST', '/api/rh/dispositivos', { colaboradorId, sistema, serial }),
  registrosDe: (id: string, de: string, ate: string) =>
    chamar<Registro[]>('GET', `/api/equipe/colaboradores/${id}/registros`, undefined, { de, ate }),
  jornadaDe: (id: string, de: string, ate: string) =>
    chamar<ResumoPeriodo>('GET', `/api/equipe/colaboradores/${id}/jornada`, undefined, { de, ate }),
  ajustes: (status: StatusAjuste) => chamar<Ajuste[]>('GET', '/api/equipe/ajustes', undefined, { status }),
  decidirAjuste: (id: string, aprovado: boolean, motivo?: string) =>
    chamar<Ajuste>('POST', `/api/equipe/ajustes/${id}/decisao`, { aprovado, motivo: motivo || undefined }),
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
  minhasAusencias: () => chamar<Ausencia[]>('GET', '/api/ponto/ausencias'),
  pedirAusencia: (pedido: PedidoAusencia) => chamar<Ausencia>('POST', '/api/ponto/ausencias', pedido),
  cancelarAusencia: (id: string) => chamar<Ausencia>('POST', `/api/ponto/ausencias/${id}/cancelamento`),
  meusFechamentos: () => chamar<Fechamento[]>('GET', '/api/ponto/fechamentos'),
  responderFechamento: (id: string, deAcordo: boolean, contestacao?: string) =>
    chamar<Fechamento>('POST', `/api/ponto/fechamentos/${id}/resposta`, { deAcordo, contestacao }),
  comprovante: (registroId: string) => chamar<Comprovante>('GET', `/api/ponto/comprovantes/${registroId}`),
  comprovantePdf: (registroId: string, nsr: number) =>
    baixar(`/api/ponto/comprovantes/${registroId}/pdf`, `comprovante-nsr-${nsr}.pdf`),
  meuAcesso: () => chamar<MeuAcesso>('GET', '/api/ponto/acesso'),
  trocarPin: (pinAtual: string | undefined, novoPin: string) => chamar<void>('PUT', '/api/ponto/pin', { pinAtual, novoPin }),
  calendario: (ano: number) => chamar<CalendarioAno>('GET', '/api/ponto/calendario', undefined, { ano }),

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
      registros: eventos.map(({ id, tipo, momento, offline, localizacao }) => ({ id, tipo, momento, offline, localizacao })),
    }),
  heartbeat: () => chamar<{ recebidoEm: string }>('POST', '/api/dispositivo/heartbeat'),

  // Fase 5: atividade agregada (RF04, RF05, RF10, RF15)
  enviarAtividade: (trechos: readonly TrechoAtividade[]) =>
    chamar<{ novos: number }>('POST', '/api/ponto/atividade', { trechos }),
  minhaAtividade: (de: string, ate: string) => chamar<ResumoAtividade>('GET', '/api/ponto/atividade', undefined, { de, ate }),
  justificarOciosidade: (inicio: string, fim: string, justificativa: JustificativaOciosidade, texto: string, de: string, ate: string) =>
    chamar<ResumoAtividade>('POST', '/api/ponto/atividade/justificativa', { inicio, fim, justificativa, texto: texto || undefined, de, ate }),
  atividadeEquipe: (de: string, ate: string) => chamar<AtividadeColaborador[]>('GET', '/api/equipe/atividade', undefined, { de, ate }),
  atividadeDe: (id: string, de: string, ate: string) =>
    chamar<ResumoAtividade>('GET', `/api/equipe/colaboradores/${id}/atividade`, undefined, { de, ate }),

  // Fase 6: projetos e alocação (RF03, RF11)
  projetosAtivos: () => chamar<Projeto[]>('GET', '/api/ponto/projetos'),
  minhaAlocacao: (de: string, ate: string) => chamar<MinhaAlocacao>('GET', '/api/ponto/alocacao', undefined, { de, ate }),
  escolherProjeto: (projetoId: string | null) => chamar<void>('PUT', '/api/ponto/alocacao', { projetoId }),
  alocacaoEquipe: (de: string, ate: string) => chamar<AlocacaoEquipe>('GET', '/api/equipe/alocacao', undefined, { de, ate }),
  projetos: () => chamar<Projeto[]>('GET', '/api/rh/projetos'),
  criarProjeto: (nome: string, descricao: string) => chamar<Projeto>('POST', '/api/rh/projetos', { nome, descricao: descricao || undefined }),
  editarProjeto: (id: string, nome: string, descricao: string | undefined, ativo: boolean) =>
    chamar<Projeto>('PUT', `/api/rh/projetos/${id}`, { nome, descricao: descricao || undefined, ativo }),
  importarProjetos: (origem: Exclude<OrigemProjeto, 'MANUAL'>, conta: string, email?: string, token?: string) =>
    chamar<ResultadoImportacaoProjetos>('POST', '/api/rh/projetos/importacao', { origem, conta, email: email || undefined, token: token || undefined }),

  // LGPD (ADR 0021): qualquer pessoa logada; a fila de pedidos é do RH
  termos: () => chamar<SituacaoTermos>('GET', '/api/conta/termos'),
  aceitarTermos: (versao: string) => chamar<SituacaoTermos>('POST', '/api/conta/termos', { versao }),
  baixarMeusDados: () => baixar('/api/conta/meus-dados', 'meus-dados.json'),
  meusPedidosLgpd: () => chamar<PedidoLgpd[]>('GET', '/api/conta/pedidos-lgpd'),
  pedirLgpd: (tipo: TipoPedidoLgpd, descricao: string) => chamar<PedidoLgpd>('POST', '/api/conta/pedidos-lgpd', { tipo, descricao }),
  pedidosLgpdEmpresa: () => chamar<PedidoLgpd[]>('GET', '/api/rh/pedidos-lgpd'),
  responderLgpd: (id: string, atendida: boolean, resposta: string) =>
    chamar<PedidoLgpd>('POST', `/api/rh/pedidos-lgpd/${id}/resposta`, { atendida, resposta }),
};
