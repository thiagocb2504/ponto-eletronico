import { ReactNode } from 'react';

/** Ícones de traço (24×24, cor = currentColor). Decorativos: o rótulo acessível fica no botão ou link. */
function Icone({ children }: { children: ReactNode }) {
  return (
    <svg className="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export const IconeSol = () => <Icone><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Icone>;
export const IconeLua = () => <Icone><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></Icone>;
export const IconeMonitor = () => <Icone><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></Icone>;
export const IconeSair = () => <Icone><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l-5-5 5-5M5 12h11" /></Icone>;
export const IconeRelogio = () => <Icone><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Icone>;
export const IconeAtividade = () => <Icone><path d="M3 12h4l3-8 4 16 3-8h4" /></Icone>;
export const IconePessoas = () => <Icone><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" /></Icone>;
export const IconeAjustes = () => <Icone><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h5M9 16.5l2 2 4-4" /></Icone>;
export const IconeEscudo = () => <Icone><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3Z" /><path d="M9 12l2 2 4-4" /></Icone>;
export const IconeCalendario = () => <Icone><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></Icone>;
export const IconeBusca = () => <Icone><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Icone>;
export const IconeEsquerda = () => <Icone><path d="m15 18-6-6 6-6" /></Icone>;
export const IconeDireita = () => <Icone><path d="m9 18 6-6-6-6" /></Icone>;
export const IconeMais = () => <Icone><path d="M12 5v14M5 12h14" /></Icone>;
export const IconeMenos = () => <Icone><path d="M5 12h14" /></Icone>;
export const IconeCheck = () => <Icone><path d="m5 12 5 5 9-10" /></Icone>;
export const IconeX = () => <Icone><path d="M6 6l12 12M18 6 6 18" /></Icone>;
export const IconeDownload = () => <Icone><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></Icone>;
export const IconeCafe = () => <Icone><path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Z" /><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3M12 3v3" /></Icone>;
export const IconeEntrar = () => <Icone><path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" /><path d="m14 17 5-5-5-5M19 12H8" /></Icone>;
export const IconeComputador = () => <Icone><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M7 21h10" /></Icone>;
export const IconeChave = () => <Icone><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9M16 7l3 3M14 9l2 2" /></Icone>;
export const IconeAlerta = () => <Icone><path d="M12 3 2 20h20L12 3Z" /><path d="M12 10v4M12 17h.01" /></Icone>;
export const IconeInfo = () => <Icone><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></Icone>;
export const IconeNuvem = () => <Icone><path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8H7Z" /></Icone>;
export const IconeMaleta = () => <Icone><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" /></Icone>;
export const IconeEscudoLgpd = () => <Icone><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3Z" /></Icone>;
export const IconeRosto = () => <Icone><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><path d="M9 10h.01M15 10h.01M9.5 15a3.5 3.5 0 0 0 5 0" /></Icone>;
export const IconeBandeira = () => <Icone><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></Icone>;
export const IconeMala = () => <Icone><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" /></Icone>;
export const IconeCoracao = () => <Icone><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /><path d="M8 11h2l1-2 2 4 1-2h2" /></Icone>;
export const IconeCadeado = () => <Icone><rect x="5" y="10" width="14" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v2" /></Icone>;
export const IconeRecibo = () => <Icone><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" /><path d="M9 8h6M9 12h6M9 16h3" /></Icone>;
export const IconeImpressora = () => <Icone><path d="M7 9V3h10v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M7 14h10v7H7z" /></Icone>;
export const IconeSino = () => <Icone><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4l2-2Z" /><path d="M10 20a2 2 0 0 0 4 0" /></Icone>;
export const IconeCofre = () => <Icone><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="12" cy="12" r="3.5" /><path d="M12 8.5V7M12 17v-1.5M15.5 12H17M7 12h1.5M7 20v1M17 20v1" /></Icone>;
export const IconeEstrela = () => <Icone><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" /></Icone>;
export const IconeTabela = () => <Icone><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M3 15h18M9 4v16" /></Icone>;
export const IconeJanelas = () => <Icone><rect x="3" y="4" width="8" height="7" rx="1" /><rect x="13" y="4" width="8" height="7" rx="1" /><rect x="3" y="13" width="8" height="7" rx="1" /><rect x="13" y="13" width="8" height="7" rx="1" /></Icone>;
export const IconeTerminal = () => <Icone><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m7 9 3 3-3 3M12 15h5" /></Icone>;
export const IconeNotebook = () => <Icone><rect x="5" y="5" width="14" height="10" rx="1.5" /><path d="M2 19h20l-2-4H4l-2 4Z" /></Icone>;
export const IconeGlobo = () => <Icone><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></Icone>;
export const IconeRecolher = () => <Icone><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M16 9l-3 3 3 3" /></Icone>;
export const IconeExpandir = () => <Icone><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M13 9l3 3-3 3" /></Icone>;
export const IconeLocal = () => <Icone><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></Icone>;
export const IconeCelular = () => <Icone><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></Icone>;
export const IconeDocumento = () => <Icone><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></Icone>;
export const IconeTurno = () => <Icone><path d="M3 12a9 9 0 1 0 9-9" /><path d="M3 4v4h4M12 7v5l3 2" /></Icone>;
/** Atividade agregada: barras de nível (ativo/ocioso), sem nada que lembre tela ou teclado. */
export const IconePulso = () => <Icone><path d="M4 20V10M9 20V4M14 20v-7M19 20v-11" /></Icone>;
export const IconeMenu = () => <Icone><path d="M4 7h16M4 12h16M4 17h16" /></Icone>;
