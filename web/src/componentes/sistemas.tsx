import { SistemaOperacional } from '../nucleo/tipos';
import { IconeGlobo, IconeJanelas, IconeNotebook, IconeTerminal } from './icones';
import { Opcao } from './Seletor';

/** Sistemas do computador autorizado, agrupados, com ícones genéricos (sem logotipos de marca). */
export const OPCOES_SISTEMA: Opcao<SistemaOperacional>[] = [
  { valor: 'WINDOWS', rotulo: 'Windows 11', detalhe: 'Piloto', grupo: 'Windows', icone: <IconeJanelas /> },
  { valor: 'WINDOWS_10', rotulo: 'Windows 10', grupo: 'Windows', icone: <IconeJanelas /> },
  { valor: 'UBUNTU', rotulo: 'Ubuntu 24.04 LTS', detalhe: 'Piloto', grupo: 'Linux', icone: <IconeTerminal /> },
  { valor: 'UBUNTU_22', rotulo: 'Ubuntu 22.04 LTS', grupo: 'Linux', icone: <IconeTerminal /> },
  { valor: 'DEBIAN', rotulo: 'Debian', grupo: 'Linux', icone: <IconeTerminal /> },
  { valor: 'FEDORA', rotulo: 'Fedora', grupo: 'Linux', icone: <IconeTerminal /> },
  { valor: 'LINUX_MINT', rotulo: 'Linux Mint', grupo: 'Linux', icone: <IconeTerminal /> },
  { valor: 'LINUX', rotulo: 'Outra distribuição Linux', grupo: 'Linux', icone: <IconeTerminal /> },
  { valor: 'MACOS', rotulo: 'macOS', grupo: 'Outros', icone: <IconeNotebook /> },
  { valor: 'CHROMEOS', rotulo: 'ChromeOS', grupo: 'Outros', icone: <IconeGlobo /> },
];

export function rotuloSistema(s: SistemaOperacional): string {
  return OPCOES_SISTEMA.find((o) => o.valor === s)?.rotulo ?? s;
}

export function IconeSistema({ sistema }: { sistema: SistemaOperacional }) {
  return <>{OPCOES_SISTEMA.find((o) => o.valor === sistema)?.icone ?? <IconeNotebook />}</>;
}
