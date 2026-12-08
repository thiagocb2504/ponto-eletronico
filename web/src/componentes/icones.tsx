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
