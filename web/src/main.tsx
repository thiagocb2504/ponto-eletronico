import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/geist-mono';
import './estilos.css';
import { aplicarTema, observarSistema } from './nucleo/tema';
import { roteador } from './rotas';

// Antes do primeiro render, para não piscar o tema errado.
aplicarTema();
observarSistema();

/** Só na build de demonstração (GitHub Pages): faixa "dados fictícios" com o botão de recomeçar. */
const FaixaDemo = import.meta.env.VITE_DEMO === 'true' ? lazy(() => import('./demo/FaixaDemo').then((m) => ({ default: m.FaixaDemo }))) : null;

const consultas = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <QueryClientProvider client={consultas}>
      {/* O espaço da faixa já fica reservado enquanto ela carrega: a tela não pula. */}
      {FaixaDemo && <Suspense fallback={<div className="faixa-demo" />}><FaixaDemo /></Suspense>}
      <RouterProvider router={roteador} />
    </QueryClientProvider>
  </StrictMode>,
);
