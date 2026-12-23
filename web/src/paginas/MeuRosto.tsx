import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { CameraFacial } from '../componentes/CameraFacial';
import { Mensagem, useTitulo } from '../componentes/comuns';
import { Dica } from '../componentes/Dica';
import { IconeChave, IconeCheck, IconeEscudoLgpd } from '../componentes/icones';
import { api } from '../nucleo/api';
import { dataHora, mensagemDeErro } from '../nucleo/formato';
import { useNavegador } from '../nucleo/navegador';
import { lembrarRosto } from '../nucleo/rosto-local';
import { podeBaterPonto, useFuso, useSessao } from '../nucleo/sessao';

/**
 * Meu rosto (RF01, RF17, LGPD). Cadastro com termo de consentimento, só no computador autorizado; o titular
 * vê a situação e apaga quando quiser. O PIN, o CPF e o RG continuam valendo sempre.
 */
export function MeuRosto() {
  useTitulo('Meu acesso');
  const fuso = useFuso();
  const sessao = useSessao();
  const nav = useNavegador();
  const consultas = useQueryClient();
  const situacao = useQuery({ queryKey: ['facial'], queryFn: api.facial });
  const [etapa, setEtapa] = useState<'inicio' | 'camera' | 'enviando'>('inicio');
  const [aceito, setAceito] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  const [confirmandoApagar, setConfirmandoApagar] = useState(false);
  const noComputador = podeBaterPonto(sessao);
  const cadastrado = situacao.data?.cadastrado;

  async function concluir(amostras: number[][]) {
    setEtapa('enviando');
    try {
      await api.cadastrarFacial(amostras, aceito);
      lembrarRosto(nav?.serial, true);
      setMsg({ tipo: 'ok', texto: 'Rosto cadastrado. Na próxima vez, entre pelo rosto na tela de login.' });
      await consultas.invalidateQueries({ queryKey: ['facial'] });
    } catch (e) {
      setMsg({ tipo: 'erro', texto: mensagemDeErro(e) });
    } finally {
      setEtapa('inicio');
    }
  }

  async function apagar() {
    try {
      await api.apagarFacial();
      lembrarRosto(nav?.serial, false);
      setConfirmandoApagar(false);
      setMsg({ tipo: 'ok', texto: 'Cadastro facial apagado. Os dados do seu rosto foram eliminados.' });
      await consultas.invalidateQueries({ queryKey: ['facial'] });
    } catch (e) {
      setMsg({ tipo: 'erro', texto: mensagemDeErro(e) });
    }
  }

  return (
    <div className="pagina">
      <div className="topo-pagina">
        <div>
          <h1>Meu acesso</h1>
          <p>Como você entra no computador de trabalho: pelo PIN que você mesmo escolhe ou só olhando para a câmera.</p>
        </div>
      </div>

      <CartaoPin />

      {msg && <Mensagem tipo={msg.tipo}>{msg.texto}</Mensagem>}

      <div className="grade-rosto">
        <section className="cartao" aria-labelledby="titulo-situacao">
          <div className="cartao-cabecalho"><div><h2 id="titulo-situacao">Reconhecimento facial</h2></div>
            {cadastrado ? <span className="selo sucesso"><IconeCheck />Cadastrado</span> : <span className="selo">Não cadastrado</span>}
          </div>
          <div className="cartao-corpo empilhar">
            {etapa === 'camera' || etapa === 'enviando' ? (
              <CameraFacial modo="cadastro" aoConcluir={(v) => void concluir(v)} aoCancelar={() => setEtapa('inicio')} />
            ) : cadastrado ? (
              <>
                <p>Cadastrado em <strong>{dataHora(situacao.data?.desde, fuso)}</strong>, com {situacao.data?.amostras} amostras do seu rosto.</p>
                <div className="linha">
                  {noComputador && <button type="button" className="botao" onClick={() => { setAceito(true); setMsg(null); setEtapa('camera'); }}>Refazer cadastro</button>}
                  {confirmandoApagar ? (
                    <>
                      <button type="button" className="botao perigo" onClick={() => void apagar()}>Sim, apagar</button>
                      <button type="button" className="botao fantasma" onClick={() => setConfirmandoApagar(false)}>Cancelar</button>
                    </>
                  ) : (
                    <Dica conteudo="Elimina os dados do seu rosto" detalhe="Direito previsto na LGPD. Você pode cadastrar de novo quando quiser.">
                      <button type="button" className="botao perigo" onClick={() => setConfirmandoApagar(true)}>Apagar meu cadastro facial</button>
                    </Dica>
                  )}
                </div>
              </>
            ) : !noComputador ? (
              <Mensagem tipo="info">O cadastro é feito no seu computador de trabalho autorizado, com a câmera dele. Entre por lá com o PIN e volte a esta tela.</Mensagem>
            ) : (
              <>
                <ol className="passos-cadastro">
                  <li>Fique num lugar iluminado, de frente para a câmera.</li>
                  <li>Siga as instruções: piscar e virar o rosto (prova de que é você, e não uma foto).</li>
                  <li>Leva uns 10 segundos.</li>
                </ol>
                <label className="check termo">
                  <input type="checkbox" checked={aceito} onChange={(e) => setAceito(e.target.checked)} />
                  <span>Li e aceito o termo de uso da biometria facial.</span>
                </label>
                <button type="button" className="botao primario grande" disabled={!aceito} onClick={() => { setMsg(null); setEtapa('camera'); }}>Cadastrar meu rosto</button>
              </>
            )}
          </div>
        </section>

        <section className="cartao termo-lgpd" aria-labelledby="titulo-termo">
          <div className="cartao-cabecalho"><div className="linha"><IconeEscudoLgpd /><h2 id="titulo-termo">Termo de uso da biometria facial</h2></div></div>
          <div className="cartao-corpo">
            <ul className="lista-check">
              <li><strong>Para que serve:</strong> só para confirmar que é você ao registrar o ponto neste sistema.</li>
              <li><strong>O que guardamos:</strong> um código numérico do rosto (vetores), <strong>cifrado</strong>. Nenhuma foto ou vídeo é gravado ou enviado: a imagem é processada só neste computador.</li>
              <li><strong>Quando a câmera liga:</strong> apenas durante o cadastro e o login. Nunca durante o trabalho.</li>
              <li><strong>É opcional:</strong> o PIN do crachá, o CPF e o RG sempre funcionam.</li>
              <li><strong>Seus direitos (LGPD):</strong> ver, refazer e apagar o cadastro a qualquer momento, nesta tela ou pedindo ao RH. No desligamento, o cadastro é eliminado.</li>
              <li><strong>Base legal:</strong> dado pessoal sensível (art. 11 da LGPD), tratado com o seu consentimento e para prevenção de fraude no registro de ponto.</li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}

/** PIN escolhido pelo próprio colaborador. Se já existe, pede o atual (a sessão pode ter sido aberta pelo rosto). */
function CartaoPin() {
  const acesso = useQuery({ queryKey: ['meu-acesso'], queryFn: api.meuAcesso });
  const consultas = useQueryClient();
  const [aberto, setAberto] = useState(false);
  const [atual, setAtual] = useState('');
  const [novo, setNovo] = useState('');
  const [confirma, setConfirma] = useState('');
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const temPin = acesso.data?.temPin;
  const invalido = novo.length > 0 && (!/^\d{4,8}$/.test(novo) || new Set(novo).size === 1);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (novo !== confirma) {
      setMsg({ tipo: 'erro', texto: 'A confirmação não bate com o novo PIN.' });
      return;
    }
    setEnviando(true);
    setMsg(null);
    try {
      await api.trocarPin(temPin ? atual : undefined, novo);
      setMsg({ tipo: 'ok', texto: 'PIN salvo. Use-o na próxima vez que entrar.' });
      setAberto(false);
      setAtual(''); setNovo(''); setConfirma('');
      await consultas.invalidateQueries({ queryKey: ['meu-acesso'] });
    } catch (er) {
      setMsg({ tipo: 'erro', texto: mensagemDeErro(er) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="cartao cartao-pin" aria-labelledby="titulo-pin">
      <div className="cartao-cabecalho">
        <div className="linha"><span className="pin-icone"><IconeChave /></span><div><h2 id="titulo-pin">PIN do crachá</h2><p>De 4 a 8 dígitos. Ninguém do RH vê o seu PIN.</p></div></div>
        <div className="linha">
          {temPin ? <span className="selo sucesso"><IconeCheck />Definido</span> : <span className="selo alerta">Ainda sem PIN</span>}
          {!aberto && <button type="button" className="botao" onClick={() => setAberto(true)}><IconeChave />{temPin ? 'Trocar meu PIN' : 'Criar meu PIN'}</button>}
        </div>
      </div>
      {(msg || aberto) && <div className="cartao-corpo empilhar">
        {msg && <Mensagem tipo={msg.tipo}>{msg.texto}</Mensagem>}
        {aberto && (
          <form className="empilhar" onSubmit={salvar}>
            <div className="grade-form">
              {temPin && <label>PIN atual<input className="campo-pin" type="password" inputMode="numeric" autoComplete="current-password" value={atual} onChange={(e) => setAtual(e.target.value.replace(/\D/g, ''))} maxLength={8} required /></label>}
              <label>Novo PIN<input className="campo-pin" type="password" inputMode="numeric" autoComplete="new-password" value={novo} onChange={(e) => setNovo(e.target.value.replace(/\D/g, ''))} maxLength={8} required aria-invalid={invalido} /></label>
              <label>Repita o novo PIN<input className="campo-pin" type="password" inputMode="numeric" autoComplete="new-password" value={confirma} onChange={(e) => setConfirma(e.target.value.replace(/\D/g, ''))} maxLength={8} required /></label>
            </div>
            <p className={`ajuda${invalido ? ' erro-texto' : ''}`}>Use de 4 a 8 dígitos e evite repetir o mesmo número (1111) ou sequências óbvias (1234).</p>
            <div className="linha">
              <button type="button" className="botao fantasma" onClick={() => setAberto(false)}>Cancelar</button>
              <button type="submit" className="botao primario" disabled={enviando || invalido || !novo || !confirma}>{enviando ? 'Salvando…' : 'Salvar PIN'}</button>
            </div>
          </form>
        )}
      </div>}
    </section>
  );
}
