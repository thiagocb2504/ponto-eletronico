import { useSyncExternalStore } from 'react';

/** Estado observável mínimo, usado por sessão, fila e tema (fora do React, para o cliente HTTP também ler). */
export class Loja<T> {
  private ouvintes = new Set<() => void>();

  constructor(private valor: T) {}

  get = (): T => this.valor;

  set(valor: T): void {
    this.valor = valor;
    this.ouvintes.forEach((f) => f());
  }

  assinar = (f: () => void): (() => void) => {
    this.ouvintes.add(f);
    return () => this.ouvintes.delete(f);
  };
}

export function useLoja<T>(loja: Loja<T>): T {
  return useSyncExternalStore(loja.assinar, loja.get, loja.get);
}
