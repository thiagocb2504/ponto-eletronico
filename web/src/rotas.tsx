import { ReactNode } from 'react';
import { Navigate, createBrowserRouter } from 'react-router';
import { Shell } from './componentes/Shell';
import { ehRh, inicioDe, podeBaterPonto, useSessao } from './nucleo/sessao';
import { Ajustes } from './paginas/Ajustes';
import { Ativar } from './paginas/Ativar';
import { Auditoria } from './paginas/Auditoria';
import { ColaboradorDetalhe } from './paginas/ColaboradorDetalhe';
import { Colaboradores } from './paginas/Colaboradores';
import { Login } from './paginas/Login';
import { MeuPonto } from './paginas/MeuPonto';
import { MeuRosto } from './paginas/MeuRosto';
import { Ponto } from './paginas/Ponto';
import { Status } from './paginas/Status';

/** Sem sessão, vai para o login. Reage na hora quando a sessão expira (401). */
function ExigeLogin({ children }: { children: ReactNode }) {
  return useSessao() ? children : <Navigate to="/login" replace />;
}

function ExigeRh({ children }: { children: ReactNode }) {
  const s = useSessao();
  return ehRh(s) ? children : <Navigate to={inicioDe(s)} replace />;
}

/** A tela de bater ponto só abre em sessão de navegador autorizado. */
function ExigeNavegadorAutorizado({ children }: { children: ReactNode }) {
  const s = useSessao();
  return podeBaterPonto(s) ? children : <Navigate to={inicioDe(s)} replace />;
}

function Inicio() {
  return <Navigate to={inicioDe(useSessao())} replace />;
}

export const roteador = createBrowserRouter([
  { path: '/login', element: <Login /> },
  { path: '/ativar', element: <Ativar /> },
  {
    path: '/',
    element: <ExigeLogin><Shell /></ExigeLogin>,
    children: [
      { index: true, element: <Inicio /> },
      { path: 'ponto', element: <ExigeNavegadorAutorizado><Ponto /></ExigeNavegadorAutorizado> },
      { path: 'status', element: <ExigeRh><Status /></ExigeRh> },
      { path: 'colaboradores', element: <ExigeRh><Colaboradores /></ExigeRh> },
      { path: 'colaboradores/:id', element: <ExigeRh><ColaboradorDetalhe /></ExigeRh> },
      { path: 'ajustes', element: <ExigeRh><Ajustes /></ExigeRh> },
      { path: 'auditoria', element: <ExigeRh><Auditoria /></ExigeRh> },
      { path: 'meu-ponto', element: <MeuPonto /> },
      { path: 'meu-rosto', element: <MeuRosto /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
