import { useState } from 'react';
import { api } from '../nucleo/api';
import { mensagemDeErro } from '../nucleo/formato';
import { autorizarNavegador, navegador } from '../nucleo/navegador';
import { Sessao } from '../nucleo/tipos';
import { Mensagem } from '../componentes/comuns';
import { IconeComputador, IconeEscudo, IconeEstrela } from '../componentes/icones';
import { PIN_DEMO, SENHA_DEMO, SERIAL_DEMO, TOKEN_DISPOSITIVO_DEMO } from './dados';

/**
 * Só na DEMONSTRAÇÃO (GitHub Pages): atalhos para entrar em cada papel sem decorar senha.
 * Tudo é fictício e fica só neste navegador.
 */
export function AcessoDemo({ aoEntrar }: { aoEntrar: (s: Sessao) => void }) {
  const [erro, setErro] = useState('');
  const [entrando, setEntrando] = useState<string | null>(null);

  async function entrar(papel: string, chamada: () => Promise<Sessao>) {
    setEntrando(papel);
    setErro('');
    try {
      aoEntrar(await chamada());
    } catch (e) {
      setErro(mensagemDeErro(e));
      setEntrando(null);
    }
  }

  const baterPonto = () => entrar('ponto', () => {
    // Este navegador vira o "computador autorizado" da Ana, como o RH faria com o link de ativação.
    autorizarNavegador(SERIAL_DEMO, TOKEN_DISPOSITIVO_DEMO);
    return api.loginDispositivo(navegador.get()!, 'PIN', PIN_DEMO);
  });

  return (
    <div className="acesso-demo">
      <div className="empilhar-p">
        <strong>Demonstração com dados fictícios</strong>
        <span className="nota">Escolha um papel. Nada sai deste navegador.</span>
      </div>
      <div className="acesso-demo-botoes">
        <button type="button" className="botao primario" disabled={!!entrando} onClick={() => void baterPonto()}>
          <IconeComputador />{entrando === 'ponto' ? 'Entrando…' : 'Colaboradora: bater ponto'}
        </button>
        <button type="button" className="botao" disabled={!!entrando} onClick={() => void entrar('rh', () => api.login('rh@demo.ponto', SENHA_DEMO))}>
          <IconeEscudo />{entrando === 'rh' ? 'Entrando…' : 'RH: painel da empresa'}
        </button>
        <button type="button" className="botao" disabled={!!entrando} onClick={() => void entrar('gestor', () => api.login('gestor@demo.ponto', SENHA_DEMO))}>
          <IconeEstrela />{entrando === 'gestor' ? 'Entrando…' : 'Gestor: a própria equipe'}
        </button>
      </div>
      <p className="nota">Ou entre pelo formulário: e-mails <code>rh@demo.ponto</code>, <code>gestor@demo.ponto</code>, <code>ana@demo.ponto</code>, senha <code>{SENHA_DEMO}</code>; no computador autorizado, PIN <code>{PIN_DEMO}</code>.</p>
      {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
    </div>
  );
}
