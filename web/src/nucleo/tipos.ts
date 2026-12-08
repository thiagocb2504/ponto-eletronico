/** Formatos da API (backend/src/main/java/.../api). Tempos de jornada sempre em minutos. */

export type Perfil = 'RH' | 'COLABORADOR';
export type TipoRegistro = 'ENTRADA' | 'ALMOCO_INICIO' | 'ALMOCO_FIM' | 'SAIDA';
export type TipoCredencial = 'PIN' | 'CPF' | 'RG';
export type SistemaOperacional = 'WINDOWS' | 'UBUNTU';
export type StatusAjuste = 'PENDENTE' | 'APROVADO' | 'RECUSADO';
export type EstadoColaborador = 'SEM_REGISTRO_HOJE' | 'TRABALHANDO' | 'EM_ALMOCO' | 'ENCERRADO';

export type Ocorrencia =
  | 'ENTRADA_DUPLICADA'
  | 'MARCACAO_SEM_ENTRADA'
  | 'ALMOCO_SEM_INICIO'
  | 'ALMOCO_SEM_FIM'
  | 'JORNADA_SEM_SAIDA'
  | 'FALTA'
  | 'ATRASO'
  | 'INTERVALO_INSUFICIENTE'
  | 'HORAS_EXTRAS_ACIMA_LIMITE'
  | 'INTERJORNADA_INSUFICIENTE'
  | 'TRABALHO_EM_DIA_SEM_JORNADA';

export interface Sessao {
  token: string;
  expiraEm: string;
  usuarioId: string;
  empresaId: string;
  perfil: Perfil;
  nome: string;
  colaboradorId?: string;
  fusoHorario: string;
  /** Presente quando este navegador está autorizado e a sessão pode registrar ponto. */
  dispositivoId?: string;
}

/** Guardado no localStorage do navegador que o RH autorizou a registrar ponto. */
export interface NavegadorAutorizado {
  serial: string;
  token: string;
}

export interface EventoPonto {
  id: string;
  tipo: TipoRegistro;
  momento: string;
  colaboradorId: string;
}

export type Situacao = 'CRIADO' | 'DUPLICADO' | 'REJEITADO';

export interface ResultadoRegistro {
  id: string;
  situacao: Situacao;
  motivo?: string;
}

export interface Colaborador {
  id: string;
  usuarioId: string;
  nome: string;
  email: string;
  perfil: Perfil;
  matricula: string;
  cargo?: string;
  dataAdmissao: string;
  dataDesligamento?: string;
  cargaDiariaMinutos: number;
  diasTrabalho: string;
  entradaPrevista?: string;
  ativo: boolean;
  /** Tem cadastro facial ativo. */
  facial: boolean;
}

export interface SituacaoFacial {
  cadastrado: boolean;
  desde?: string;
  amostras: number;
}

export interface NovoColaborador {
  nome: string;
  email: string;
  senha?: string;
  perfil?: Perfil;
  matricula: string;
  cargo?: string;
  dataAdmissao: string;
  /** Jornada é a mesma para todos (8 h, 5x2): o backend ignora carga e dias. */
  entradaPrevista?: string;
}

export interface Dispositivo {
  id: string;
  colaboradorId: string;
  sistema: SistemaOperacional;
  serial: string;
  ultimoHeartbeat?: string;
  ativo: boolean;
}

export interface DispositivoCriado {
  dispositivo: Dispositivo;
  tokenDispositivo: string;
}

export interface StatusColaborador {
  colaboradorId: string;
  nome: string;
  matricula: string;
  estado: EstadoColaborador;
  ultimaMarcacao?: string;
  online: boolean;
  ultimoHeartbeat?: string;
}

export interface Registro {
  id: string;
  tipo: TipoRegistro;
  momento: string;
  recebidoEm: string;
  origem: 'AGENTE' | 'RH';
  ajusteId?: string;
  /** Anulada por ajuste aprovado: aparece no espelho, mas não conta no cálculo. */
  desconsiderado: boolean;
}

export interface JornadaDia {
  data: string;
  trabalhadoMin: number;
  intervaloMin: number;
  previstoMin: number;
  saldoMin: number;
  extrasMin: number;
  atrasoMin: number;
  parcial: boolean;
  primeiraEntrada?: string;
  ultimaSaida?: string;
  ocorrencias: Ocorrencia[];
}

export interface ResumoPeriodo {
  inicio: string;
  fim: string;
  trabalhadoMin: number;
  previstoMin: number;
  extrasMin: number;
  saldoMin: number;
  faltas: number;
  atrasos: number;
  diasComInconsistencia: number;
  dias: JornadaDia[];
}

export interface Ajuste {
  id: string;
  colaboradorId: string;
  tipo: 'INCLUSAO' | 'DESCONSIDERACAO';
  registroId?: string;
  registroTipo?: TipoRegistro;
  registroMomento?: string;
  novoTipo?: TipoRegistro;
  novoMomento?: string;
  justificativa: string;
  status: StatusAjuste;
  solicitadoEm: string;
  decididoPor?: string;
  decididoEm?: string;
  motivoDecisao?: string;
}

export interface EntradaAuditoria {
  id: number;
  usuarioId?: string;
  usuarioNome?: string;
  acao: string;
  alvo?: string;
  status?: number;
  momento: string;
  ip?: string;
}
