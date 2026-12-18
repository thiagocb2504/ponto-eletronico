/** Formatos da API (backend/src/main/java/.../api). Tempos de jornada sempre em minutos. */

export type Perfil = 'RH' | 'GESTOR' | 'COLABORADOR';
export type TipoRegistro = 'ENTRADA' | 'ALMOCO_INICIO' | 'ALMOCO_FIM' | 'SAIDA';
export type TipoCredencial = 'PIN' | 'CPF' | 'RG';
/** WINDOWS = Windows 11 e UBUNTU = Ubuntu 24.04 (piloto); os demais são inventário (tudo roda no navegador). */
export type SistemaOperacional =
  | 'WINDOWS' | 'WINDOWS_10' | 'UBUNTU' | 'UBUNTU_22' | 'DEBIAN' | 'FEDORA' | 'LINUX_MINT' | 'LINUX' | 'MACOS' | 'CHROMEOS';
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
  /** O RH liberou o ponto pelo celular desta pessoa, com área permitida (ADR 0020). */
  pontoCelular?: boolean;
}

/** Guardado no localStorage do navegador que o RH autorizou a registrar ponto. */
export interface NavegadorAutorizado {
  serial: string;
  token: string;
}

export interface Localizacao {
  latitude: number;
  longitude: number;
  precisao?: number;
}

export interface EventoPonto {
  id: string;
  tipo: TipoRegistro;
  momento: string;
  colaboradorId: string;
  /** Ficou na fila por falta de rede (AFD: marcação off-line). */
  offline?: boolean;
  /** Ponto pelo celular: lida só no momento da marcação; o servidor guarda só a distância. */
  localizacao?: Localizacao;
}

/** AGENTE = computador autorizado; CELULAR = celular liberado pelo RH; RH = ajuste aprovado. */
export type OrigemRegistro = 'AGENTE' | 'CELULAR' | 'RH';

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
  /** Colaborador (perfil GESTOR) que aprova os pedidos desta pessoa. */
  gestorId?: string;
  /** Escala vigente hoje (ADR 0018). */
  escala: Escala;
  escalaDescricao: string;
  inicioCiclo?: string;
  /** CPF guardado (cifrado) para comprovante, AFD e AEJ. */
  temCpf: boolean;
  /** Ponto pelo celular liberado, com a área permitida (ADR 0020). */
  pontoCelular: boolean;
  areaLatitude?: number;
  areaLongitude?: number;
  areaRaioM?: number;
  areaNome?: string;
}

/** Escalas que o RH pode atribuir (backend: jornada/Escala). */
export type Escala = 'PADRAO_8H_5X2' | 'SEIS_POR_UM' | 'DOZE_POR_TRINTA_E_SEIS' | 'MEIO_PERIODO_6H' | 'MEIO_PERIODO_4H'
  | 'NOTURNO_5X2';

export interface EscalaCatalogo {
  escala: Escala;
  descricao: string;
  cargaDiariaMinutos: number;
  diasSemana: number[];
  porCiclo: boolean;
  noturna: boolean;
  entradaPadrao: string;
  horasSemanais: number;
  horasMensais: number;
}

export interface VigenciaEscala {
  escala: Escala;
  descricao: string;
  entradaPrevista?: string;
  inicioCiclo?: string;
  vigenteDesde: string;
}

export interface NovaEscala {
  escala: Escala;
  entradaPrevista?: string;
  inicioCiclo?: string;
  vigenteDesde?: string;
}

export interface AreaCelular {
  liberado: boolean;
  latitude?: number;
  longitude?: number;
  raioM?: number;
  nome?: string;
}

/** Importação de colaboradores por planilha. */
export interface LinhaImportacao {
  numero: number;
  matricula: string;
  nome: string;
  situacao: 'OK' | 'ERRO';
  mensagens: string[];
}

export interface ResultadoImportacao {
  gravado: boolean;
  validas: number;
  comErro: number;
  linhas: LinhaImportacao[];
}

export interface EtapaImplantacao {
  chave: 'empresa' | 'feriados' | 'colaboradores' | 'equipes' | 'computadores' | 'fiscalizacao';
  titulo: string;
  feita: boolean;
  detalhe: string;
}

/** LGPD (ADR 0021). */
export type TipoPedidoLgpd = 'CONFIRMACAO' | 'ACESSO' | 'CORRECAO' | 'ELIMINACAO' | 'PORTABILIDADE' | 'INFORMACAO' | 'REVOGACAO';
export type SituacaoPedidoLgpd = 'ABERTA' | 'ATENDIDA' | 'RECUSADA';

export interface PedidoLgpd {
  id: string;
  usuarioId: string;
  nome: string;
  tipo: TipoPedidoLgpd;
  descricao: string;
  situacao: SituacaoPedidoLgpd;
  criadaEm: string;
  /** 15 dias depois do pedido (LGPD art. 19, II). */
  prazo: string;
  resposta?: string;
  respondidaEm?: string;
}

export interface SituacaoTermos {
  versao: string;
  aceito: boolean;
}

/** Dados do empregador (AFD tipo 2 e comprovante). */
export interface DadosEmpresa {
  nome: string;
  cnpj: string;
  localPrestacao?: string;
  cnoCaepf?: string;
  fusoHorario: string;
}

/** O que falta para cumprir a Portaria 671 (REP-P). */
export interface SituacaoRep {
  inpiInformado: boolean;
  inpi: string;
  certificadoConfigurado: boolean;
  localInformado: boolean;
  colaboradoresSemCpf: number;
  pendencias: string[];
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
  entradaPrevista?: string;
  /** Opcional no cadastro, mas exigido no comprovante e no AFD (Portaria 671). */
  cpf?: string;
  /** Sem escala: 8 h 5x2. */
  escala?: Escala;
  inicioCiclo?: string;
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
  origem: OrigemRegistro;
  ajusteId?: string;
  /** Ponto pelo celular: fora da área permitida (ou sem localização). */
  foraDaArea?: boolean;
  /** Distância até a área, em metros (−1 = o celular não informou a localização). */
  distanciaM?: number;
  /** Anulada por ajuste aprovado: aparece no espelho, mas não conta no cálculo. */
  desconsiderado: boolean;
  /** Número sequencial do comprovante (Portaria 671/2021). */
  nsr?: number;
}

/** O que o dia é para a jornada (backend: jornada/TipoDia). */
export type TipoDia = 'TRABALHO' | 'FOLGA' | 'FERIADO' | 'FERIAS' | 'ATESTADO' | 'ABONO' | 'LICENCA' | 'FORA_DO_CONTRATO';

export interface JornadaDia {
  data: string;
  tipoDia: TipoDia;
  /** Nome do feriado ou motivo da ausência. */
  descricaoDia?: string;
  /** Minutos da jornada cobertos por ausência justificada. */
  abonadoMin: number;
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

// ---- Fase 7: calendário, ausências, fechamento, comprovante, acesso e equipe ----

export type TipoAusencia = 'FERIAS' | 'ATESTADO' | 'ABONO' | 'LICENCA';
export type StatusAusencia = 'PENDENTE' | 'APROVADA' | 'RECUSADA' | 'CANCELADA';

export interface Ausencia {
  id: string;
  colaboradorId: string;
  tipo: TipoAusencia;
  inicio: string;
  fim: string;
  /** Só no abono de algumas horas num dia. */
  minutos?: number;
  motivo: string;
  status: StatusAusencia;
  solicitadoEm: string;
  decididoPor?: string;
  decididoEm?: string;
  motivoDecisao?: string;
}

export interface PedidoAusencia {
  tipo: TipoAusencia;
  inicio: string;
  fim: string;
  minutos?: number;
  motivo: string;
}

export type SituacaoFechamento = 'AGUARDANDO' | 'DE_ACORDO' | 'CONTESTADO' | 'REABERTO';

export interface Fechamento {
  id: string;
  colaboradorId: string;
  /** Primeiro dia do mês (AAAA-MM-01). */
  competencia: string;
  trabalhadoMin: number;
  previstoMin: number;
  extrasMin: number;
  extras100Min: number;
  saldoPeriodoMin: number;
  saldoAnteriorMin: number;
  saldoFinalMin: number;
  faltas: number;
  atrasos: number;
  fechadoEm: string;
  situacao: SituacaoFechamento;
  respondidoEm?: string;
  contestacao?: string;
}

export interface LinhaFechamento {
  colaboradorId: string;
  nome: string;
  matricula: string;
  fechamento?: Fechamento;
  trabalhadoMin: number;
  previstoMin: number;
  saldoPeriodoMin: number;
  saldoAnteriorMin: number;
  saldoFinalMin: number;
  faltas: number;
  atrasos: number;
  pendencias: { data: string; motivo: string }[];
}

export interface ResultadoFechamento {
  colaboradorId: string;
  fechado: boolean;
  motivo?: string;
}

export interface Comprovante {
  registroId: string;
  nsr: number;
  empresaNome: string;
  cnpj: string;
  cnoCaepf?: string;
  localPrestacao?: string;
  /** Número de registro do programa no INPI (vazio enquanto não sai). */
  inpi: string;
  colaboradorNome: string;
  /** Só aparece para o próprio trabalhador e para quem acompanha a equipe. */
  cpf?: string;
  matricula: string;
  tipo: TipoRegistro;
  momento: string;
  recebidoEm: string;
  origem: OrigemRegistro;
  fusoHorario: string;
  codigo: string;
  /** SHA-256 da marcação, o mesmo do registro tipo 7 do AFD. */
  hash?: string;
  offline?: boolean;
}

export type Abrangencia = 'NACIONAL' | 'ESTADUAL' | 'MUNICIPAL' | 'EMPRESA' | 'SUGESTAO';

export interface Feriado {
  id?: string;
  data: string;
  nome: string;
  abrangencia: Abrangencia;
  removivel: boolean;
}

export interface CalendarioAno {
  ano: number;
  feriados: Feriado[];
  sugestoes: Feriado[];
}

export interface MeuAcesso {
  temPin: boolean;
  bancoDeHorasMin: number;
  entradaPrevista?: string;
  escala: Escala;
  escalaDescricao: string;
  /** Jornada do dia na escala vigente (anel e previsão de saída). */
  cargaDiariaMinutos: number;
  noturna: boolean;
  pontoCelular: boolean;
  areaNome?: string;
  areaRaioM?: number;
}

export interface CodigoGerado {
  codigo: string;
  expiraEm: string;
}

export type TipoPendencia = 'SEM_ENTRADA_HOJE' | 'DIA_INCOMPLETO' | 'FALTA' | 'FORA_DA_AREA';

export interface Pendencia {
  colaboradorId: string;
  nome: string;
  tipo: TipoPendencia;
  data: string;
  ocorrencias: Ocorrencia[];
  /** Ex.: "1,2 km da área" (ponto pelo celular). */
  detalhe?: string;
}

// ---- Fase 5: atividade agregada (só ativo/ocioso; nunca tela, tecla, aba ou URL) ----

export type EstadoAtividade = 'ATIVO' | 'OCIOSO';
export type JustificativaOciosidade = 'REUNIAO' | 'CHAMADA' | 'PAUSA' | 'OUTRO';

/** Trecho medido no navegador autorizado; o id torna o reenvio idempotente. */
export interface TrechoAtividade {
  id: string;
  inicio: string;
  fim: string;
  estado: EstadoAtividade;
}

export interface Ociosidade {
  inicio: string;
  fim: string;
  minutos: number;
  alerta: boolean;
  justificativa?: JustificativaOciosidade;
  texto?: string;
}

export interface DiaAtividade {
  data: string;
  ativoMin: number;
  ociosoMin: number;
  alertas: Ociosidade[];
}

export interface ResumoAtividade {
  dias: DiaAtividade[];
  ativoMin: number;
  ociosoMin: number;
  mediaOciosaDiaMin: number;
  alertas: number;
  alertasPendentes: number;
}

export interface AtividadeColaborador {
  colaboradorId: string;
  nome: string;
  matricula: string;
  ativoMin: number;
  ociosoMin: number;
  mediaOciosaDiaMin: number;
  diasMedidos: number;
  alertas: number;
  alertasPendentes: number;
}

// ---- Fase 6: projetos e alocação ----

export type OrigemProjeto = 'MANUAL' | 'JIRA' | 'GITHUB';

export interface Projeto {
  id: string;
  nome: string;
  descricao?: string;
  origem: OrigemProjeto;
  idExterno?: string;
  ativo: boolean;
}

export interface HorasProjeto {
  projetoId: string;
  projeto: string;
  minutos: number;
}

export interface MinhaAlocacao {
  atual?: Projeto;
  desde?: string;
  periodo: HorasProjeto[];
}

export interface LinhaProjeto {
  projetoId: string;
  projeto: string;
  origem: OrigemProjeto;
  ativo: boolean;
  minutos: number;
  pessoas: { colaboradorId: string; nome: string; minutos: number }[];
}

export interface LinhaPessoaProjeto {
  colaboradorId: string;
  nome: string;
  matricula: string;
  projetoAtualId?: string;
  projetoAtual?: string;
  minutos: number;
  projetos: HorasProjeto[];
}

export interface AlocacaoEquipe {
  projetos: LinhaProjeto[];
  pessoas: LinhaPessoaProjeto[];
  totalMin: number;
}

export interface ResultadoImportacaoProjetos {
  novos: number;
  existentes: number;
  nomes: string[];
}
