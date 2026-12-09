import { FormEvent, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { CameraFacial } from '../componentes/CameraFacial';
import { Mensagem, useTitulo } from '../componentes/comuns';
import { IconeComputador, IconeEntrar, IconeEscudoLgpd } from '../componentes/icones';
import { LayoutAcesso } from '../componentes/LayoutAcesso';
import { api } from '../nucleo/api';
import { ErroHttp } from '../nucleo/erro-http';
import { preaquecerMotor, temWebGl } from '../nucleo/facial';
import { mensagemDeErro } from '../nucleo/formato';
import { useNavegador } from '../nucleo/navegador';
import { lembrarRosto, rostoCadastradoAqui } from '../nucleo/rosto-local';
import { guardarSessao, inicioDe, motivoSaida } from '../nucleo/sessao';
import { origemDe, transicaoDeSessao } from '../nucleo/transicao-sessao';
import { Sessao, TipoCredencial } from '../nucleo/tipos';

const CREDENCIAIS: { valor: TipoCredencial; rotulo: string; campo: string }[] = [
  { valor: 'PIN', rotulo: 'PIN', campo: 'PIN do crachá' }, { valor: 'CPF', rotulo: 'CPF', campo: 'CPF' }, { valor: 'RG', rotulo: 'RG', campo: 'RG' },
];

/** RF01. Num computador autorizado, o padrão é PIN do crachá; fora dele, só e-mail e senha. */
export function Login() {
  useTitulo('Entrar');
  const navegar = useNavigate();
  const nav = useNavegador();
  const [modo, setModo] = useState<'rosto' | 'senha' | 'credencial'>(
    nav ? (rostoCadastradoAqui(nav.serial) && temWebGl() ? 'rosto' : 'credencial') : 'senha');
  const [camera, setCamera] = useState(false);

  // No computador autorizado, baixa os modelos do rosto em segundo plano: o login facial fica rápido (meta: 3 s).
  useEffect(() => { if (nav) preaquecerMotor(); }, [nav]);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [tipo, setTipo] = useState<TipoCredencial>('PIN');
  const [valor, setValor] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  /** Botão (ou oval da câmera) de onde o círculo da animação de entrada nasce. */
  const origem = useRef<HTMLElement | null>(null);

  /** Guarda a sessão e entra no app com a animação de revelação. */
  function concluirLogin(s: Sessao) {
    void transicaoDeSessao('entrar', origemDe(origem.current), async () => {
      guardarSessao(s);
      await navegar(inicioDe(s), { replace: true, flushSync: true });
    });
  }

  async function executar(chamada: () => Promise<Sessao>, limpar: () => void) {
    setEnviando(true);
    setErro('');
    try {
      concluirLogin(await chamada());
    } catch (e) {
      setErro(mensagemDeErro(e));
      setEnviando(false);
      limpar();
    }
  }

  async function entrarComRosto(vetores: number[][]) {
    if (!nav) return;
    setEnviando(true);
    setErro('');
    try {
      const s = await api.loginFacial(nav, vetores[0]!);
      lembrarRosto(nav.serial, true);
      origem.current = document.querySelector('.moldura-rosto');
      concluirLogin(s);
    } catch (e) {
      setEnviando(false);
      setCamera(false);
      if (e instanceof ErroHttp && e.status === 422) {
        lembrarRosto(nav.serial, false);
        setModo('credencial');
      }
      setErro(mensagemDeErro(e));
    }
  }

  const entrarComSenha = (e: FormEvent) => { e.preventDefault(); void executar(() => api.login(email.trim(), senha, nav), () => setSenha('')); };
  const entrarComCredencial = (e: FormEvent) => { e.preventDefault(); if (nav) void executar(() => api.loginDispositivo(nav, tipo, valor), () => setValor('')); };

  return (
    <LayoutAcesso titulo="Seu ponto, sem papel e sem planilha.">
      <div className="empilhar">
        <h2 className="titulo-form">Entrar</h2>
        {nav
          ? <span className="selo marca"><IconeComputador />Computador autorizado: {nav.serial}</span>
          : <p className="nota">Para bater o ponto, use o computador de trabalho autorizado pelo RH. Aqui você também consulta horários, saldo e ajustes.</p>}
      </div>
      {motivoSaida === 'expirou' && <Mensagem tipo="aviso">Sua sessão expirou. Entre de novo.</Mensagem>}

      {nav && (
        <div className="segmentado" role="tablist" aria-label="Forma de entrar">
          <button type="button" role="tab" aria-selected={modo === 'rosto'} onClick={() => { setModo('rosto'); setErro(''); }}>Rosto</button>
          <button type="button" role="tab" aria-selected={modo === 'credencial'} onClick={() => { setModo('credencial'); setCamera(false); setErro(''); }}>Crachá, CPF ou RG</button>
          <button type="button" role="tab" aria-selected={modo === 'senha'} onClick={() => { setModo('senha'); setCamera(false); setErro(''); }}>E-mail</button>
        </div>
      )}

      {modo === 'rosto' && nav ? (
        camera ? (
          <CameraFacial modo="login" aoConcluir={(v) => void entrarComRosto(v)} rotuloCancelar="Usar PIN em vez do rosto"
            aoCancelar={() => { setCamera(false); setModo('credencial'); }} />
        ) : (
          <div className="pilha">
            {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
            <button type="button" className="botao primario largo grande" disabled={enviando} onClick={() => { setErro(''); setCamera(true); }}>
              <IconeEntrar />{enviando ? 'Entrando…' : 'Entrar com o rosto'}
            </button>
            <p className="nota linha privacidade"><IconeEscudoLgpd />A câmera liga só agora e a imagem não sai deste computador.</p>
            <p className="nota">Ainda não cadastrou? Entre com o PIN e vá em "Meu rosto".</p>
          </div>
        )
      ) : modo === 'credencial' && nav ? (
        <form className="pilha" onSubmit={entrarComCredencial}>
          <div className="segmentado" role="radiogroup" aria-label="Tipo de documento">
            {CREDENCIAIS.map((c) => <button key={c.valor} type="button" role="radio" aria-checked={tipo === c.valor} onClick={() => setTipo(c.valor)}>{c.rotulo}</button>)}
          </div>
          <label>{CREDENCIAIS.find((c) => c.valor === tipo)!.campo}
            <input className="campo-grande" type="password" value={valor} onChange={(e) => setValor(e.target.value)} autoComplete="off" autoFocus
              inputMode={tipo === 'RG' ? 'text' : 'numeric'} required />
          </label>
          {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
          <button type="submit" className="botao primario largo grande" disabled={!valor || enviando} onPointerDown={(e) => { origem.current = e.currentTarget; }} onFocus={(e) => { origem.current = e.currentTarget; }}><IconeEntrar />{enviando ? 'Entrando…' : 'Entrar'}</button>
        </form>
      ) : (
        <form className="pilha" onSubmit={entrarComSenha}>
          <label>E-mail<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required autoFocus /></label>
          <label>Senha<input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" required /></label>
          {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
          <button type="submit" className="botao primario largo grande" disabled={!email || !senha || enviando} onPointerDown={(e) => { origem.current = e.currentTarget; }} onFocus={(e) => { origem.current = e.currentTarget; }}><IconeEntrar />{enviando ? 'Entrando…' : 'Entrar'}</button>
        </form>
      )}
    </LayoutAcesso>
  );
}
