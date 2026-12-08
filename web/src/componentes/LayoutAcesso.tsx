import { ReactNode } from 'react';
import { Marca, SeletorTema } from './comuns';
import { IconeCalendario, IconeEscudoLgpd, IconeNuvem } from './icones';

/** Login e ativação: painel da marca à esquerda (no celular vira uma faixa) e o formulário à direita. */
export function LayoutAcesso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="login">
      <section className="heroi login-marca" aria-label="Sobre o Ponto">
        <Marca />
        <h1>{titulo}</h1>
        <ul>
          <li><IconeNuvem /><div><strong>Funciona até sem internet</strong>A marcação fica guardada no navegador e é enviada sozinha.</div></li>
          <li><IconeCalendario /><div><strong>Seu mês num relance</strong>Saldo, horas e previsão de saída, sem planilha.</div></li>
          <li><IconeEscudoLgpd /><div><strong>Privado por padrão</strong>Sem captura de tela nem de conteúdo. Dados protegidos pela LGPD.</div></li>
        </ul>
        <p className="rodape-marca nota">Jornada 8h · escala 5x2 · 40h semanais</p>
      </section>
      <section className="login-form">
        <div className="tema-canto"><SeletorTema /></div>
        <div className="conteudo-form">{children}</div>
      </section>
    </div>
  );
}
