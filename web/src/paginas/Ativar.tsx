import { FormEvent, useState } from 'react';
import { Link } from 'react-router';
import { Mensagem, useTitulo } from '../componentes/comuns';
import { IconeComputador } from '../componentes/icones';
import { LayoutAcesso } from '../componentes/LayoutAcesso';
import { autorizarNavegador, removerAutorizacao, useNavegador } from '../nucleo/navegador';
import { podeBaterPonto, sair, sessao } from '../nucleo/sessao';

/** Lê serial e token do fragmento (#) e já apaga da barra de endereço. O fragmento nunca vai ao servidor. */
function lerFragmento(): { serial: string; token: string } {
  const params = new URLSearchParams(window.location.hash.slice(1));
  if (window.location.hash) history.replaceState(null, '', window.location.pathname);
  return { serial: params.get('serial') ?? '', token: params.get('token') ?? '' };
}

/** Autoriza este navegador a registrar ponto (ADR 0011). O RH abre aqui o link gerado na aba Computadores. */
export function Ativar() {
  useTitulo('Autorizar computador');
  const atual = useNavegador();
  const [inicial] = useState(lerFragmento);
  const [serial, setSerial] = useState(inicial.serial);
  const [token, setToken] = useState(inicial.token);
  const [concluido, setConcluido] = useState(false);

  function autorizar(e: FormEvent) {
    e.preventDefault();
    autorizarNavegador(serial, token);
    if (sessao.get() && !podeBaterPonto(sessao.get())) sair(); // sessão antiga não pode bater ponto: novo login
    setConcluido(true);
  }

  return (
    <LayoutAcesso titulo="Autorize este computador para bater ponto.">
      <h2 className="titulo-form">Autorizar computador</h2>
      {concluido ? (
        <>
          <Mensagem tipo="ok">Pronto. Este navegador agora registra ponto como <strong>{atual?.serial}</strong>.</Mensagem>
          <p className="nota">Use sempre este navegador neste computador. Limpar os dados do navegador desfaz a autorização.</p>
          <Link to="/login" className="botao primario largo grande">Ir para o login</Link>
        </>
      ) : (
        <>
          <p className="nota">Feito pelo RH, uma vez por computador, com o link gerado na página do colaborador.</p>
          {atual && <Mensagem tipo="aviso">Já autorizado como <strong>{atual.serial}</strong>. Continuar substitui a autorização.</Mensagem>}
          <form className="pilha" onSubmit={autorizar}>
            <label>Serial do computador<input value={serial} onChange={(e) => setSerial(e.target.value)} autoComplete="off" required /></label>
            <label>Token do computador<input type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" required minLength={20} /></label>
            <button type="submit" className="botao primario largo grande" disabled={!serial || token.length < 20}><IconeComputador />Autorizar este navegador</button>
          </form>
          {atual && <button type="button" className="botao perigo largo" onClick={() => { removerAutorizacao(); setSerial(''); setToken(''); }}>Remover autorização deste navegador</button>}
        </>
      )}
    </LayoutAcesso>
  );
}
