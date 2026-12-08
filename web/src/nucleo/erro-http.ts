/** Erro de uma chamada à API. status 0 = sem conexão. detalhe vem do ProblemDetail do backend. */
export class ErroHttp extends Error {
  constructor(
    readonly status: number,
    readonly detalhe?: string,
  ) {
    super(detalhe ?? `HTTP ${status}`);
    this.name = 'ErroHttp';
  }
}
