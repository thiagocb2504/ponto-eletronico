import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CameraFacial } from '../componentes/CameraFacial';
import { Mensagem, useTitulo } from '../componentes/comuns';
import { Dica } from '../componentes/Dica';
import { IconeCheck, IconeEscudoLgpd } from '../componentes/icones';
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
  useTitulo('Meu rosto');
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
          <h1>Meu rosto</h1>
          <p>Entre no computador de trabalho só olhando para a câmera. É opcional: o PIN do crachá, o CPF e o RG continuam valendo.</p>
        </div>
      </div>

      {msg && <Mensagem tipo={msg.tipo}>{msg.texto}</Mensagem>}

      <div className="grade-rosto">
        <section className="cartao" aria-labelledby="titulo-situacao">
          <div className="cartao-cabecalho"><div><h2 id="titulo-situacao">Situação</h2></div>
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
                  <span>Li e aceito o termo de uso da biometria facial ao lado.</span>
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
