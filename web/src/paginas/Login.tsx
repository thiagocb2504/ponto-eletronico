import { FormEvent, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { CameraFacial } from '../componentes/CameraFacial';
import { Mensagem, useTitulo } from '../componentes/comuns';
import { IconeChave, IconeComputador, IconeEntrar, IconeEscudoLgpd } from '../componentes/icones';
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

/** Só na build de demonstração (GitHub Pages): atalhos para entrar como RH, gestor ou colaboradora. */
const AcessoDemo = import.meta.env.VITE_DEMO === 'true' ? lazy(() => import('../demo/AcessoDemo').then((m) => ({ default: m.AcessoDemo }))) : null;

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
  const [primeiro, setPrimeiro] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [novoPin, setNovoPin] = useState('');
  const [confirmaPin, setConfirmaPin] = useState('');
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
  const criarPin = (e: FormEvent) => {
    e.preventDefault();
    if (novoPin !== confirmaPin) {
      setErro('A confirmação não bate com o PIN escolhido.');
      return;
    }
    if (nav) void executar(() => api.primeiroAcesso(nav, codigo, novoPin), () => { setNovoPin(''); setConfirmaPin(''); });
  };
  const pinFraco = novoPin.length > 0 && (!/^\d{4,8}$/.test(novoPin) || new Set(novoPin).size === 1);

  return (
    <LayoutAcesso titulo="Seu ponto, sem papel e sem planilha.">
      <div className="empilhar">
        <h2 className="titulo-form">Entrar</h2>
        {nav
          ? <span className="selo marca"><IconeComputador />Computador autorizado: {nav.serial}</span>
          : <p className="nota">Para bater o ponto, use o computador de trabalho autorizado pelo RH. Aqui você também consulta horários, saldo e ajustes.</p>}
      </div>
      {motivoSaida === 'expirou' && <Mensagem tipo="aviso">Sua sessão expirou. Entre de novo.</Mensagem>}
      {AcessoDemo && <Suspense fallback={null}><AcessoDemo aoEntrar={(s) => { origem.current = document.activeElement as HTMLElement; concluirLogin(s); }} /></Suspense>}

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
      ) : modo === 'credencial' && nav && primeiro ? (
        <form className="pilha primeiro-acesso" onSubmit={criarPin}>
          <div className="passo-acesso"><span>1</span><div><strong>Código do RH</strong><small>8 dígitos, vale uma vez.</small></div></div>
          <input className="campo-grande campo-codigo" value={codigo.replace(/(\d{4})(\d)/, '$1 $2')} aria-label="Código de primeiro acesso"
            onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 8))} inputMode="numeric" autoComplete="one-time-code" autoFocus required placeholder="0000 0000" />
          <div className="passo-acesso"><span>2</span><div><strong>Seu novo PIN</strong><small>De 4 a 8 dígitos. Só você vai saber.</small></div></div>
          <div className="grade-form">
            <label>PIN<input className="campo-grande" type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={novoPin} aria-invalid={pinFraco}
              onChange={(e) => setNovoPin(e.target.value.replace(/\D/g, ''))} required /></label>
            <label>Repita<input className="campo-grande" type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={confirmaPin}
              onChange={(e) => setConfirmaPin(e.target.value.replace(/\D/g, ''))} required /></label>
          </div>
          {pinFraco && <p className="ajuda erro-texto">Use de 4 a 8 dígitos, sem repetir o mesmo número.</p>}
          {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
          <button type="submit" className="botao primario largo grande" disabled={codigo.length !== 8 || !novoPin || !confirmaPin || pinFraco || enviando}
            onPointerDown={(e) => { origem.current = e.currentTarget; }} onFocus={(e) => { origem.current = e.currentTarget; }}><IconeChave />{enviando ? 'Criando…' : 'Criar PIN e entrar'}</button>
          <button type="button" className="botao fantasma" onClick={() => { setPrimeiro(false); setErro(''); }}>Já tenho PIN</button>
        </form>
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
          <button type="button" className="link-acao" onClick={() => { setPrimeiro(true); setErro(''); }}>Primeiro acesso? Tenho um código do RH</button>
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
