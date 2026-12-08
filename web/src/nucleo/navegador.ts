import { Loja, useLoja } from './loja';
import { NavegadorAutorizado } from './tipos';

const CHAVE = 'ponto.navegador';

/**
 * Autorização deste navegador para registrar ponto (ADR 0011). O RH gera um link de ativação no painel e o
 * abre no Chrome do computador do colaborador; serial e token ficam no localStorage daquele navegador.
 * Só o servidor valida o token: aqui ele é apenas guardado e enviado no login.
 */
export const navegador = new Loja<NavegadorAutorizado | null>(ler());

export function autorizarNavegador(serial: string, token: string): void {
  const dados = { serial: serial.trim(), token: token.trim() };
  localStorage.setItem(CHAVE, JSON.stringify(dados));
  navegador.set(dados);
}

export function removerAutorizacao(): void {
  localStorage.removeItem(CHAVE);
  navegador.set(null);
}

export function useNavegador(): NavegadorAutorizado | null {
  return useLoja(navegador);
}

function ler(): NavegadorAutorizado | null {
  try {
    const dados = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as NavegadorAutorizado | null;
    return dados?.serial && dados?.token ? dados : null;
  } catch {
    return null;
  }
}
