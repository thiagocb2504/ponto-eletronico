import { ReactNode } from 'react';
import { Marca, SeletorTema } from './comuns';
import { MostradorRelogio, RelogioDigital } from './RelogioLogin';

/**
 * Login e ativação: cartão centralizado e alto na tela, logo abaixo da webcam do notebook (que fica no meio, em
 * cima). Assim, quem entra pelo rosto lê a instrução olhando quase direto para a câmera. Fundo verde da marca
 * com aurora lenta, a hora certa no topo e um mostrador de relógio atrás do cartão (é um sistema de ponto).
 * Movimento só em CSS, e desligado com "reduzir movimento".
 */
export function LayoutAcesso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="login">
      <div className="login-fundo" aria-hidden="true"><span /><span /><span /></div>
      <header className="login-topo login-marca">
        <Marca />
        <RelogioDigital />
        <div className="tema-canto"><SeletorTema /></div>
      </header>
      <main className="login-centro">
        {/* Título só para leitor de tela: a tela mostra apenas o cartão (a apresentação comercial fica fora do app). */}
        <h1 className="sr-only">{titulo}</h1>
        <div className="palco-cartao">
          <MostradorRelogio />
          <section className="cartao-acesso">{children}</section>
        </div>
      </main>
    </div>
  );
}
