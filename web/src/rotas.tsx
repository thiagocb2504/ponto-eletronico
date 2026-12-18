import { ReactNode } from 'react';
import { Navigate, createBrowserRouter } from 'react-router';
import { Shell } from './componentes/Shell';
import { acompanhaEquipe, ehRh, inicioDe, podeBaterPonto, useSessao } from './nucleo/sessao';
import { Calendario } from './paginas/Calendario';
import { Comprovante } from './paginas/Comprovante';
import { Fechamento } from './paginas/Fechamento';
import { Fiscalizacao } from './paginas/Fiscalizacao';
import { Privacidade } from './paginas/Privacidade';
import { PrimeirosPassos } from './paginas/PrimeirosPassos';
import { MinhasAusencias } from './paginas/MinhasAusencias';
import { Ajustes } from './paginas/Ajustes';
import { Ativar } from './paginas/Ativar';
import { Atividade } from './paginas/Atividade';
import { Projetos } from './paginas/Projetos';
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

/** RH (empresa toda) ou gestor (só a própria equipe, ADR 0016). */
function ExigeEquipe({ children }: { children: ReactNode }) {
  const s = useSessao();
  return acompanhaEquipe(s) ? children : <Navigate to={inicioDe(s)} replace />;
}

/** A tela de bater ponto só abre em navegador autorizado ou no celular de quem o RH liberou (ADR 0020). */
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
      { path: 'status', element: <ExigeEquipe><Status /></ExigeEquipe> },
      { path: 'colaboradores', element: <ExigeEquipe><Colaboradores /></ExigeEquipe> },
      { path: 'colaboradores/:id', element: <ExigeEquipe><ColaboradorDetalhe /></ExigeEquipe> },
      { path: 'ajustes', element: <ExigeEquipe><Ajustes /></ExigeEquipe> },
      { path: 'atividade', element: <ExigeEquipe><Atividade /></ExigeEquipe> },
      { path: 'projetos', element: <ExigeEquipe><Projetos /></ExigeEquipe> },
      { path: 'calendario', element: <ExigeEquipe><Calendario /></ExigeEquipe> },
      { path: 'fechamento', element: <ExigeRh><Fechamento /></ExigeRh> },
      { path: 'fiscalizacao', element: <ExigeRh><Fiscalizacao /></ExigeRh> },
      { path: 'primeiros-passos', element: <ExigeRh><PrimeirosPassos /></ExigeRh> },
      { path: 'auditoria', element: <ExigeRh><Auditoria /></ExigeRh> },
      { path: 'meu-ponto', element: <MeuPonto /> },
      { path: 'minhas-ausencias', element: <MinhasAusencias /> },
      { path: 'meu-acesso', element: <MeuRosto /> },
      { path: 'meu-rosto', element: <Navigate to="/meu-acesso" replace /> },
      { path: 'comprovante/:id', element: <Comprovante /> },
      { path: 'privacidade', element: <Privacidade /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
// No GitHub Pages o app fica numa subpasta (/ponto-eletronico/); em produção, na raiz.
], { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' });
