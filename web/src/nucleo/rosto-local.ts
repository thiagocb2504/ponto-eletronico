/** Lembra, neste navegador, que o colaborador do computador já cadastrou o rosto (para abrir o login no "Rosto"). */
const chave = (serial: string) => `ponto.facial.${serial}`;

export const rostoCadastradoAqui = (serial?: string) => !!serial && localStorage.getItem(chave(serial)) === '1';
export function lembrarRosto(serial: string | undefined, cadastrado: boolean): void {
  if (!serial) return;
  if (cadastrado) localStorage.setItem(chave(serial), '1');
  else localStorage.removeItem(chave(serial));
}
