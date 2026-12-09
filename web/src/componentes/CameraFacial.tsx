import { useEffect, useRef, useState } from 'react';
import { analisar, carregarMotor, descritor } from '../nucleo/facial';
import { avancar, Desafio, EstadoProva, Fase, iniciarProva, sinalDeVida, sortearDesafios } from '../nucleo/prova-de-vida';
import { Mensagem } from './comuns';
import { IconeEscudoLgpd } from './icones';

interface Props {
  modo: 'login' | 'cadastro';
  /** login: 1 vetor (média de 3 quadros). cadastro: 5 vetores, um por quadro capturado. */
  aoConcluir: (vetores: number[][]) => void;
  aoCancelar: () => void;
  rotuloCancelar?: string;
}

const LIMITE_MS = 25_000;
const ELIPSE = 'M50 4 A46 56 0 1 1 50 116 A46 56 0 1 1 50 4';
const INTERVALO_ANALISE_MS = 60;
const INTERVALO_CAPTURA_MS = 220;

const ETAPAS: Record<Fase, string> = { posicionar: 'Enquadrar', observar: 'Conferir', piscar: 'Piscar', virar: 'Virar', capturar: 'Capturar', concluido: 'Pronto' };

/**
 * Câmera com prova de vida. No login ela é passiva: basta olhar para a câmera; só se não houver sinal de vida
 * (ex.: uma foto) pede uma piscada. No cadastro, feito uma vez e com consentimento, pede piscar e virar. A câmera liga só aqui e desliga ao terminar, cancelar ou sair da tela.
 * Nada da imagem é guardado nem enviado: cada quadro vira medidas e, no fim, vetores numéricos.
 */
export function CameraFacial({ modo, aoConcluir, aoCancelar, rotuloCancelar = 'Cancelar' }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const passiva = modo === 'login';
  const [desafios] = useState<Desafio[]>(() => (passiva ? [] : sortearDesafios(2)));
  const [estado, setEstado] = useState<EstadoProva>(() => iniciarProva(desafios, passiva));
  const [situacao, setSituacao] = useState<'carregando' | 'ativa' | 'processando' | 'erro'>('carregando');
  const [erro, setErro] = useState('');
  const concluir = useRef(aoConcluir);
  concluir.current = aoConcluir;

  useEffect(() => {
    let vivo = true;
    let fluxo: MediaStream | null = null;
    let quadro = 0;
    const capturasNecessarias = modo === 'cadastro' ? 5 : 3;
    const vetores: number[][] = [];
    let atual = iniciarProva(desafios, passiva);
    let ultimaAnalise = 0;
    let ultimaCaptura = 0;
    let ocupado = false;
    const inicio = performance.now();

    const parar = () => {
      vivo = false;
      cancelAnimationFrame(quadro);
      fluxo?.getTracks().forEach((t) => t.stop());
    };

    (async () => {
      try {
        const [m, stream] = await Promise.all([
          carregarMotor(),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }),
        ]);
        fluxo = stream;
        if (!vivo || !video.current) return parar();
        video.current.srcObject = stream;
        await video.current.play();
        setSituacao('ativa');

        const passo = async () => {
          if (!vivo || !video.current) return;
          const agora = performance.now();
          if (agora - inicio > LIMITE_MS) {
            parar();
            setSituacao('erro');
            setErro('Não foi possível confirmar o rosto a tempo. Verifique a iluminação e tente de novo.');
            return;
          }
          if (!ocupado && agora - ultimaAnalise >= INTERVALO_ANALISE_MS && video.current.readyState >= 2) {
            ultimaAnalise = agora;
            const { medida, pontos } = analisar(m, video.current, agora);
            // Espaça as capturas: quadros quase iguais não ajudam a média.
            const podeCapturar = !!pontos && agora - ultimaCaptura >= INTERVALO_CAPTURA_MS;
            const r = avancar(atual, medida, agora, capturasNecessarias, podeCapturar);
            if (import.meta.env.DEV && atual.fase === 'observar' && r.estado.fase !== 'observar') {
              // Só em desenvolvimento, para calibrar: dois números, nunca imagem nem vetor.
              const v = sinalDeVida(atual.amostras);
              console.debug(`[prova de vida] ${r.estado.fase} formas=${v.variacaoFormas.toFixed(3)} deformacao=${v.deformacao.toFixed(4)} quadros=${atual.amostras.length}`);
            }
            if (r.estado.capturas < atual.capturas) vetores.length = 0; // sem sinal de vida: recaptura após piscar
            atual = r.estado;
            setEstado(r.estado);
            if (r.capturar) {
              ocupado = true;
              ultimaCaptura = agora;
              vetores.push(await descritor(m, video.current, pontos!));
              ocupado = false;
            }
            if (atual.fase === 'concluido' && vetores.length >= capturasNecessarias) {
              parar();
              setSituacao('processando');
              concluir.current(modo === 'login' ? [media(vetores)] : vetores);
              return;
            }
          }
          quadro = requestAnimationFrame(() => void passo());
        };
        quadro = requestAnimationFrame(() => void passo());
      } catch (e) {
        parar();
        if (!vivo && !(e instanceof DOMException)) return;
        setSituacao('erro');
        const nome = (e as DOMException).name;
        setErro(e instanceof Error && e.name === 'SemSuporteFacial' ? e.message : nome === 'NotAllowedError' ? 'O acesso à câmera foi negado. Libere a câmera para este site no navegador.'
          : nome === 'NotFoundError' ? 'Nenhuma câmera encontrada neste computador.'
            : nome === 'NotReadableError' ? 'A câmera está em uso por outro programa.'
              : 'Não foi possível iniciar o reconhecimento facial neste navegador.');
      }
    })();
    return parar;
  }, [desafios, modo, passiva]);

  // Login passivo: "Enquadrar → Conferir"; se precisar de gesto, ganha "Piscar → Capturar".
  const etapas: Fase[] = passiva
    ? ['posicionar', 'observar', ...(estado.desafios.length ? [...estado.desafios, 'capturar' as const] : [])]
    : ['posicionar', ...desafios, 'capturar'];
  const indice = estado.fase === 'concluido' ? etapas.length : etapas.indexOf(estado.fase);
  const emCaptura = estado.fase === 'capturar' || estado.fase === 'observar';
  const progresso = situacao === 'processando' ? 1 : (indice + (emCaptura ? estado.capturas / (modo === 'cadastro' ? 5 : 3) : 0)) / etapas.length;

  return (
    <div className="camera-facial">
      <div className={`moldura-rosto ${situacao} fase-${estado.fase}`}>
        <video ref={video} playsInline muted aria-label="Imagem da câmera (não é gravada)" />
        <svg className="anel-rosto" viewBox="0 0 100 120" aria-hidden="true">
          {/* Elipse como caminho que começa no topo: o progresso cresce no sentido horário, sem girar o SVG. */}
          <path d={ELIPSE} pathLength={100} className="trilha" />
          <path d={ELIPSE} pathLength={100} className="progresso" strokeDasharray={`${progresso * 100} 100`} />
        </svg>
        {situacao === 'carregando' && <div className="camera-sobre">Preparando a câmera…</div>}
        {situacao === 'processando' && <div className="camera-sobre">Conferindo…</div>}
      </div>

      <p className="instrucao" role="status" aria-live="polite">{situacao === 'erro' ? '' : situacao === 'carregando' ? 'Preparando…' : estado.aviso}</p>
      <ol className="etapas-rosto" aria-label="Etapas">
        {etapas.map((f, i) => <li key={f} className={i < indice ? 'feita' : i === indice ? 'atual' : ''}>{ETAPAS[f]}</li>)}
      </ol>
      {situacao === 'erro' && <Mensagem tipo="erro">{erro}</Mensagem>}
      <p className="nota linha privacidade"><IconeEscudoLgpd />A imagem não sai deste computador. Só um código numérico do rosto é enviado.</p>
      <button type="button" className="botao fantasma" onClick={aoCancelar}>{rotuloCancelar}</button>
    </div>
  );
}

function media(vetores: number[][]): number[] {
  return vetores[0]!.map((_, i) => vetores.reduce((s, v) => s + v[i]!, 0) / vetores.length);
}
