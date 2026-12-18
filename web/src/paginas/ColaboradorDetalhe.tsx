import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, ReactNode, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Avatar, Mensagem, Vazio, useTitulo } from '../componentes/comuns';
import { Espelho } from '../componentes/Espelho';
import { CartaoAusencia, FormAusencia } from '../componentes/Ausencias';
import { Seletor } from '../componentes/Seletor';
import { IconeSistema, OPCOES_SISTEMA, rotuloSistema } from '../componentes/sistemas';
import {
  IconeAtividade, IconeCadeado, IconeCalendario, IconeChave, IconeCheck, IconeCofre, IconeComputador, IconeEsquerda, IconeEstrela,
  IconeCafe, IconeCelular, IconeLocal, IconeMais, IconeMaleta, IconePessoas, IconeRelogio, IconeRosto, IconeSair,
} from '../componentes/icones';
import { ESCALAS, OPCOES_ESCALA } from '../componentes/escalas';
import { lerLocalizacao } from '../nucleo/localizacao';
import { api } from '../nucleo/api';
import {
  ROTULO_SITUACAO_FECHAMENTO, dataBr, dataHora, hoje, hora, horas, maiuscula, mensagemDeErro, nomeCompetencia, saldo,
  tempoDeCasa,
} from '../nucleo/formato';
import { ehRh, useFuso, useSessao } from '../nucleo/sessao';
import { CodigoGerado, Colaborador, DispositivoCriado, Escala, Perfil, SistemaOperacional, TipoCredencial } from '../nucleo/tipos';
import { Dica } from '../componentes/Dica';
import { CampoData, CampoHora } from '../componentes/CamposDataHora';
import { AtividadeDoPeriodo } from '../componentes/atividade';

type Aba = 'espelho' | 'ausencias' | 'atividade' | 'jornada' | 'acesso' | 'computadores' | 'desligamento';

/** Página de um colaborador: espelho, credenciais, computadores autorizados e desligamento (RF08, RF09). */
export function ColaboradorDetalhe() {
  const { id = '' } = useParams();
  const [busca] = useSearchParams();
  const [aba, setAba] = useState<Aba>(busca.get('aba') === 'atividade' ? 'atividade' : 'espelho');
  const fusoEmpresa = useFuso();
  const rh = ehRh(useSessao());
  const colaboradores = useQuery({ queryKey: ['colaboradores'], queryFn: api.colaboradores });
  const c = colaboradores.data?.find((x) => x.id === id);
  useTitulo(c?.nome ?? 'Colaborador');

  if (colaboradores.error) return <div className="pagina"><Mensagem tipo="erro">{mensagemDeErro(colaboradores.error)}</Mensagem></div>;
  if (colaboradores.isLoading) return <div className="pagina"><div className="esqueleto esqueleto-pessoa" /></div>;
  if (!c) return <div className="pagina"><Mensagem tipo="erro">Colaborador não encontrado.</Mensagem></div>;

  const abas: [Aba, string][] = [['espelho', 'Espelho de ponto'], ['ausencias', 'Férias e fechamentos'], ['atividade', 'Atividade']];
  if (rh) abas.push(['jornada', 'Escala e celular'], ['acesso', 'Acesso e equipe'], ['computadores', 'Computadores']);
  if (rh && !c.dataDesligamento) abas.push(['desligamento', 'Desligamento']);
  const gestor = c.gestorId ? colaboradores.data?.find((x) => x.id === c.gestorId) : undefined;

  return (
    <div className="pagina">
      <Link to="/colaboradores" className="voltar"><IconeEsquerda />{rh ? 'Colaboradores' : 'Minha equipe'}</Link>
      <CabecalhoColaborador c={c} gestor={gestor} />

      <div className="abas" role="tablist" aria-label="Seções do colaborador">
        {abas.map(([valor, rotulo]) => (
          <button key={valor} type="button" role="tab" aria-selected={aba === valor} onClick={() => setAba(valor)}>{rotulo}</button>
        ))}
      </div>

      {aba === 'espelho' && <Espelho colaboradorId={c.id} />}
      {aba === 'ausencias' && <AusenciasDoColaborador colaborador={c} />}
      {aba === 'atividade' && <AtividadeDoPeriodo colaboradorId={c.id} fuso={fusoEmpresa} />}
      {aba === 'acesso' && (
        <div className="grade-2">
          <PrimeiroAcesso colaborador={c} />
          <PerfilEquipe colaborador={c} todos={colaboradores.data ?? []} />
          <Acesso colaborador={c} />
          <Facial colaborador={c} />
        </div>
      )}
      {aba === 'jornada' && (
        <div className="grade-2">
          <EscalaDoColaborador colaborador={c} />
          <CelularDoColaborador colaborador={c} />
        </div>
      )}
      {aba === 'computadores' && <Computadores colaborador={c} />}
      {aba === 'desligamento' && <Desligamento colaborador={c} aoDesligar={() => setAba('espelho')} />}
    </div>
  );
}

function Facial({ colaborador }: { colaborador: Colaborador }) {
  const consultas = useQueryClient();
  const [confirmando, setConfirmando] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  async function apagar() {
    try {
      await api.rhApagarFacial(colaborador.id);
      setConfirmando(false);
      setMsg({ tipo: 'ok', texto: 'Cadastro facial eliminado.' });
      await consultas.invalidateQueries({ queryKey: ['colaboradores'] });
    } catch (e) {
      setMsg({ tipo: 'erro', texto: mensagemDeErro(e) });
    }
  }
  return (
    <section className="cartao" aria-labelledby="titulo-facial">
      <div className="cartao-cabecalho">
        <div><h2 id="titulo-facial">Reconhecimento facial</h2><p>O próprio colaborador cadastra em "Meu rosto", no computador autorizado, aceitando o termo.</p></div>
        {colaborador.facial ? <span className="selo sucesso">Cadastrado</span> : <span className="selo">Não cadastrado</span>}
      </div>
      <div className="cartao-corpo empilhar">
        <p className="nota">Guardamos só um código numérico do rosto, cifrado. Nenhuma foto. O RH não vê nem baixa esse dado.</p>
        {colaborador.facial && (confirmando ? (
          <div className="linha">
            <button type="button" className="botao perigo" onClick={() => void apagar()}>Sim, eliminar</button>
            <button type="button" className="botao fantasma" onClick={() => setConfirmando(false)}>Cancelar</button>
          </div>
        ) : (
          <div><button type="button" className="botao perigo" onClick={() => setConfirmando(true)}>Eliminar cadastro facial</button></div>
        ))}
        {msg && <Mensagem tipo={msg.tipo}>{msg.texto}</Mensagem>}
      </div>
    </section>
  );
}

/** Escala vigente e troca a partir de uma data (ADR 0018): os dias anteriores continuam com a escala antiga. */
function EscalaDoColaborador({ colaborador }: { colaborador: Colaborador }) {
  const consultas = useQueryClient();
  const fuso = useFuso();
  const historico = useQuery({ queryKey: ['escalas-de', colaborador.id], queryFn: () => api.escalasDe(colaborador.id) });
  const [escala, setEscala] = useState<Escala>(colaborador.escala);
  const [entrada, setEntrada] = useState(colaborador.entradaPrevista?.slice(0, 5) ?? '');
  const [inicioCiclo, setInicioCiclo] = useState(colaborador.inicioCiclo ?? '');
  const [desde, setDesde] = useState(hoje(fuso));
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const info = ESCALAS[escala];

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setMsg(null);
    try {
      await api.definirEscala(colaborador.id, { escala, entradaPrevista: entrada || undefined, inicioCiclo: info.porCiclo ? inicioCiclo : undefined, vigenteDesde: desde });
      await Promise.all([
        consultas.invalidateQueries({ queryKey: ['colaboradores'] }),
        consultas.invalidateQueries({ queryKey: ['escalas-de', colaborador.id] }),
        consultas.invalidateQueries({ queryKey: ['espelho'] }),
      ]);
      setMsg({ tipo: 'ok', texto: `Escala ${info.curto} a partir de ${dataBr(desde)}.` });
    } catch (er) {
      setMsg({ tipo: 'erro', texto: mensagemDeErro(er) });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="cartao" aria-labelledby="titulo-escala">
      <div className="cartao-cabecalho"><div><h2 id="titulo-escala">Escala</h2>
        <p>Hoje: <strong>{ESCALAS[colaborador.escala].curto}</strong>. {ESCALAS[colaborador.escala].detalhe}.</p></div></div>
      <form className="cartao-corpo empilhar" onSubmit={salvar}>
        <div className="grade-form">
          <Seletor rotulo="Nova escala" valor={escala} aoMudar={setEscala} opcoes={OPCOES_ESCALA} />
          <CampoData rotulo="Vale a partir de" valor={desde} aoMudar={setDesde} obrigatorio />
          {info.porCiclo && <CampoData rotulo="Primeiro plantão do ciclo" valor={inicioCiclo} aoMudar={setInicioCiclo} obrigatorio />}
          <CampoHora rotulo="Entrada prevista" valor={entrada} aoMudar={setEntrada} ajuda={info.noturna ? 'Sem ela, 22h.' : 'Sem ela, vale a da escala.'} />
        </div>
        <p className="nota">{horas(info.cargaMin)} por dia de trabalho. Mês já fechado não aceita troca retroativa.{info.noturna ? ' Das 22h às 5h, cada 52 min 30 s valem 1 h e geram adicional noturno.' : ''}</p>
        <div className="linha"><button type="submit" className="botao primario" disabled={ocupado || (info.porCiclo && !inicioCiclo)}><IconeRelogio />Salvar escala</button></div>
        {msg && <Mensagem tipo={msg.tipo}>{msg.texto}</Mensagem>}
        {(historico.data?.length ?? 0) > 0 && (
          <ol className="linha-escalas" aria-label="Histórico de escalas">
            {historico.data!.slice().reverse().map((v) => (
              <li key={v.vigenteDesde}><strong>{ESCALAS[v.escala].curto}</strong><span>desde {dataBr(v.vigenteDesde)}</span>
                {v.entradaPrevista && <small>entrada {v.entradaPrevista.slice(0, 5)}</small>}</li>
            ))}
          </ol>
        )}
      </form>
    </section>
  );
}

/**
 * Ponto pelo celular (ADR 0020): o RH libera pessoa a pessoa e define a área (centro e raio). Fora da área a
 * marcação vale e é sinalizada. A localização da pessoa só é lida na hora da marcação e nunca é guardada.
 */
function CelularDoColaborador({ colaborador }: { colaborador: Colaborador }) {
  const consultas = useQueryClient();
  const [lat, setLat] = useState(colaborador.areaLatitude?.toString() ?? '');
  const [lon, setLon] = useState(colaborador.areaLongitude?.toString() ?? '');
  const [raio, setRaio] = useState(String(colaborador.areaRaioM ?? 300));
  const [nome, setNome] = useState(colaborador.areaNome ?? '');
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro' | 'info'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const numero = (v: string) => Number(v.replace(',', '.'));
  const valido = lat !== '' && lon !== '' && Math.abs(numero(lat)) <= 90 && Math.abs(numero(lon)) <= 180 && numero(raio) >= 50 && numero(raio) <= 5000;

  async function enviar(liberado: boolean) {
    setOcupado(true);
    setMsg(null);
    try {
      await api.definirCelular(colaborador.id, liberado
        ? { liberado, latitude: numero(lat), longitude: numero(lon), raioM: Math.round(numero(raio)), nome: nome.trim() || undefined }
        : { liberado });
      await consultas.invalidateQueries({ queryKey: ['colaboradores'] });
      setMsg({ tipo: 'ok', texto: liberado ? 'Ponto pelo celular liberado. Vale a partir do próximo login da pessoa.' : 'Ponto pelo celular bloqueado.' });
    } catch (er) {
      setMsg({ tipo: 'erro', texto: mensagemDeErro(er) });
    } finally {
      setOcupado(false);
    }
  }

  async function aquiAgora() {
    setMsg({ tipo: 'info', texto: 'Lendo a localização deste aparelho…' });
    const l = await lerLocalizacao();
    if (!l) {
      setMsg({ tipo: 'erro', texto: 'Não foi possível ler a localização. Confira a permissão do navegador ou digite as coordenadas.' });
      return;
    }
    setLat(String(l.latitude));
    setLon(String(l.longitude));
    setMsg({ tipo: 'info', texto: `Centro definido onde você está (precisão de ${l.precisao ?? '?'} m). Confira e salve.` });
  }

  return (
    <section className="cartao" aria-labelledby="titulo-celular">
      <div className="cartao-cabecalho"><div><h2 id="titulo-celular" className="linha"><IconeCelular />Ponto pelo celular</h2>
        <p>{colaborador.pontoCelular ? <>Liberado{colaborador.areaNome ? `, área ${colaborador.areaNome}` : ''}, raio de {colaborador.areaRaioM} m.</> : 'Bloqueado: o ponto só vale no computador autorizado.'}</p></div></div>
      <form className="cartao-corpo empilhar" onSubmit={(e) => { e.preventDefault(); void enviar(true); }}>
        <div className="grade-form">
          <label>Nome da área<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Obra Centro" maxLength={100} /></label>
          <label>Raio (metros)<input value={raio} onChange={(e) => setRaio(e.target.value)} inputMode="numeric" /><span className="ajuda">De 50 m a 5 km.</span></label>
          <label>Latitude<input value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" placeholder="-23.561400" /></label>
          <label>Longitude<input value={lon} onChange={(e) => setLon(e.target.value)} inputMode="decimal" placeholder="-46.655900" /></label>
        </div>
        <div className="linha envolver">
          <button type="button" className="botao" onClick={() => void aquiAgora()}><IconeLocal />Usar onde estou agora</button>
          <button type="submit" className="botao primario" disabled={!valido || ocupado}><IconeCheck />{colaborador.pontoCelular ? 'Salvar área' : 'Liberar celular'}</button>
          {colaborador.pontoCelular && <button type="button" className="botao perigo" disabled={ocupado} onClick={() => void enviar(false)}>Bloquear</button>}
        </div>
        <p className="nota">Na marcação, o celular informa a posição só naquele instante; guardamos apenas a distância até a área. Fora dela, a marcação vale e aparece para você conferir.</p>
        {msg && <Mensagem tipo={msg.tipo}>{msg.texto}</Mensagem>}
      </form>
    </section>
  );
}

function Acesso({ colaborador }: { colaborador: Colaborador }) {
  const consultas = useQueryClient();
  const [tipo, setTipo] = useState<TipoCredencial>('PIN');
  const [valor, setValor] = useState('');
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setMsg(null);
    try {
      await api.definirCredencial(colaborador.id, tipo, valor);
      setValor('');
      if (tipo === 'CPF') await consultas.invalidateQueries({ queryKey: ['colaboradores'] });
      setMsg({ tipo: 'ok', texto: `${tipo} definido. O valor anterior deixou de valer.` });
    } catch (er) {
      setMsg({ tipo: 'erro', texto: mensagemDeErro(er) });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="cartao" aria-labelledby="titulo-acesso">
      <div className="cartao-cabecalho"><div><h2 id="titulo-acesso">PIN do crachá, CPF ou RG</h2>
        <p>Usado para entrar no computador autorizado. Guardamos só o hash (Argon2id): nem o RH vê o valor depois.
          O CPF também fica cifrado, porque a Portaria 671 exige ele no comprovante e no AFD.</p></div>
        <span className={`selo ${colaborador.temCpf ? 'sucesso' : 'alerta'}`}>{colaborador.temCpf ? 'CPF informado' : 'Falta o CPF'}</span></div>
      <form className="cartao-corpo empilhar" onSubmit={salvar}>
        <div className="segmentado" role="radiogroup" aria-label="Tipo de credencial">
          {(['PIN', 'CPF', 'RG'] as const).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => setTipo(t)}>{t === 'PIN' ? 'PIN do crachá' : t}</button>
          ))}
        </div>
        <div className="linha-form">
          <label>Novo {tipo === 'PIN' ? 'PIN' : tipo}<input type="password" value={valor} onChange={(e) => setValor(e.target.value)} autoComplete="off" inputMode={tipo === 'RG' ? 'text' : 'numeric'} /></label>
          <button type="submit" className="botao primario" disabled={!valor || ocupado}><IconeChave />Salvar</button>
        </div>
        <p className="ajuda">PIN: 4 a 8 dígitos, sem repetir um só dígito. Prefira o código de primeiro acesso: assim só a pessoa conhece o PIN.</p>
        {msg && <Mensagem tipo={msg.tipo}>{msg.texto}</Mensagem>}
      </form>
    </section>
  );
}

function Computadores({ colaborador }: { colaborador: Colaborador }) {
  const fuso = useFuso();
  const consultas = useQueryClient();
  const dispositivos = useQuery({ queryKey: ['dispositivos'], queryFn: api.dispositivos });
  const deles = (dispositivos.data ?? []).filter((d) => d.colaboradorId === colaborador.id);
  const [serial, setSerial] = useState('');
  const [sistema, setSistema] = useState<SistemaOperacional>('WINDOWS');
  const [erro, setErro] = useState('');
  const [criado, setCriado] = useState<DispositivoCriado | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  /** O token vai no fragmento (#): o navegador não o envia ao servidor nem o grava em logs. */
  const link = (n: DispositivoCriado) => `${window.location.origin}/ativar#${new URLSearchParams({ serial: n.dispositivo.serial, token: n.tokenDispositivo })}`;

  async function registrar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setErro('');
    setCriado(null);
    setCopiado(false);
    try {
      setCriado(await api.registrarDispositivo(colaborador.id, sistema, serial.trim()));
      setSerial('');
      await consultas.invalidateQueries({ queryKey: ['dispositivos'] });
    } catch (er) {
      setErro(mensagemDeErro(er));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="grade-2">
      <section className="cartao" aria-labelledby="titulo-comp">
        <div className="cartao-cabecalho"><div><h2 id="titulo-comp">Computadores autorizados</h2><p>Só neles o colaborador consegue bater ponto.</p></div></div>
        <div className="cartao-corpo empilhar">
          {deles.map((d) => (
            <div key={d.id} className="linha entre pedido">
              <div className="ajuste-pedido">
                <span className="ajuste-icone inclusao"><IconeSistema sistema={d.sistema} /></span>
                <div><strong className="mono">{d.serial}</strong><div className="nota">{rotuloSistema(d.sistema)} · {d.ultimoHeartbeat ? `última vez aberto ${dataHora(d.ultimoHeartbeat, fuso)}` : 'ainda não foi aberto'}</div></div>
              </div>
              {d.ativo ? <span className="selo sucesso">Ativo</span> : <span className="selo">Inativo</span>}
            </div>
          ))}
          {deles.length === 0 && <Vazio icone={<IconeComputador />}>Nenhum computador autorizado ainda.</Vazio>}
        </div>
      </section>

      {!colaborador.dataDesligamento && (
        <section className="cartao" aria-labelledby="titulo-novo-comp">
          <div className="cartao-cabecalho"><div><h2 id="titulo-novo-comp">Autorizar um computador</h2><p>Gera um link para abrir no Chrome da máquina do colaborador.</p></div></div>
          <form className="cartao-corpo empilhar" onSubmit={registrar}>
            <div className="grade-form">
              <label>Serial do equipamento<input value={serial} onChange={(e) => setSerial(e.target.value)} autoComplete="off" placeholder="Ex.: PC-0042" /></label>
              <Seletor rotulo="Sistema" valor={sistema} opcoes={OPCOES_SISTEMA} aoMudar={setSistema} />
            </div>
            <Dica conteudo="Gera um link de uso único" detalhe="Abra no Chrome do computador do colaborador. O token vai depois do #, então não fica em log nenhum.">
              <button type="submit" className="botao primario" disabled={!serial.trim() || ocupado}><IconeComputador />Gerar link de autorização</button>
            </Dica>
            {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
            {criado && (
              <>
                <Mensagem tipo="ok"><strong>{criado.dispositivo.serial} registrado.</strong> Abra o link no Chrome do computador do colaborador. <strong>Ele não será mostrado de novo.</strong></Mensagem>
                <div className="segredo">{link(criado)}</div>
                <button type="button" className="botao" onClick={() => void navigator.clipboard.writeText(link(criado)).then(() => setCopiado(true))}>{copiado ? 'Link copiado' : 'Copiar link'}</button>
              </>
            )}
          </form>
        </section>
      )}
    </div>
  );
}

function Desligamento({ colaborador, aoDesligar }: { colaborador: Colaborador; aoDesligar: () => void }) {
  const fuso = useFuso();
  const consultas = useQueryClient();
  const [data, setData] = useState(() => hoje(fuso));
  const [confirmo, setConfirmo] = useState(false);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function desligar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setErro('');
    try {
      await api.desligar(colaborador.id, data);
      await consultas.invalidateQueries({ queryKey: ['colaboradores'] });
      aoDesligar();
    } catch (er) {
      setErro(mensagemDeErro(er));
      setOcupado(false);
    }
  }

  return (
    <section className="cartao" aria-labelledby="titulo-deslig">
      <div className="cartao-cabecalho"><div><h2 id="titulo-deslig">Desligar {colaborador.nome.split(' ')[0]}</h2><p>Esta ação bloqueia o acesso imediatamente.</p></div></div>
      <form className="cartao-corpo empilhar" onSubmit={desligar}>
        <ul className="lista-check">
          <li>Bloqueia o acesso ao sistema.</li>
          <li>Desativa PIN, CPF, RG e os computadores autorizados.</li>
          <li><strong>Elimina o template facial</strong> (LGPD).</li>
          <li>Os registros de ponto continuam guardados: são obrigação legal.</li>
        </ul>
        <div className="linha-form">
          <CampoData rotulo="Último dia de trabalho" valor={data} aoMudar={setData} min={colaborador.dataAdmissao} obrigatorio />
        </div>
        <label className="check"><input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} /> Confirmo o desligamento</label>
        <div><button type="submit" className="botao perigo" disabled={!data || !confirmo || ocupado}>Desligar colaborador</button></div>
        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
      </form>
    </section>
  );
}

/** Código de uso único (48 h) para a pessoa criar o próprio PIN no computador autorizado. */
function PrimeiroAcesso({ colaborador }: { colaborador: Colaborador }) {
  const fuso = useFuso();
  const [codigo, setCodigo] = useState<CodigoGerado | null>(null);
  const [erro, setErro] = useState('');
  const [copiado, setCopiado] = useState(false);
  async function gerar() {
    setErro('');
    setCopiado(false);
    try {
      setCodigo(await api.gerarCodigoAcesso(colaborador.id));
    } catch (e) {
      setErro(mensagemDeErro(e));
    }
  }
  return (
    <section className="cartao cartao-codigo" aria-labelledby="titulo-primeiro">
      <div className="cartao-cabecalho"><div><h2 id="titulo-primeiro">Primeiro acesso</h2>
        <p>Gere um código e entregue à pessoa. No computador autorizado, ela escolhe "Primeiro acesso" e cria o próprio PIN.</p></div></div>
      <div className="cartao-corpo empilhar">
        {codigo ? (
          <div className="codigo-gerado" aria-live="polite">
            <span className="rotulo">Código de {colaborador.nome.split(' ')[0]}</span>
            <strong className="mono">{codigo.codigo.slice(0, 4)} {codigo.codigo.slice(4)}</strong>
            <span className="nota">Vale até {dataHora(codigo.expiraEm, fuso)} e uma única vez. Não aparece de novo.</span>
            <button type="button" className="botao pequeno" onClick={() => void navigator.clipboard?.writeText(codigo.codigo).then(() => setCopiado(true))}>{copiado ? 'Copiado' : 'Copiar código'}</button>
          </div>
        ) : (
          <button type="button" className="botao primario" disabled={!!colaborador.dataDesligamento} onClick={() => void gerar()}><IconeChave />Gerar código de primeiro acesso</button>
        )}
        {codigo && <button type="button" className="botao fantasma pequeno" onClick={() => void gerar()}>Gerar outro (o anterior deixa de valer)</button>}
        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
      </div>
    </section>
  );
}

/** Perfil de acesso e gestor da equipe (ADR 0016). */
function PerfilEquipe({ colaborador, todos }: { colaborador: Colaborador; todos: Colaborador[] }) {
  const consultas = useQueryClient();
  const sessao = useSessao();
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  const gestores = todos.filter((x) => x.perfil === 'GESTOR' && x.id !== colaborador.id && !x.dataDesligamento);
  const equipe = todos.filter((x) => x.gestorId === colaborador.id);
  const souEu = colaborador.usuarioId === sessao?.usuarioId;

  async function executar(acao: () => Promise<void>, texto: string) {
    setMsg(null);
    try {
      await acao();
      setMsg({ tipo: 'ok', texto });
      await consultas.invalidateQueries({ queryKey: ['colaboradores'] });
    } catch (e) {
      setMsg({ tipo: 'erro', texto: mensagemDeErro(e) });
    }
  }

  const PERFIS: [Perfil, string, string][] = [
    ['COLABORADOR', 'Colaborador', 'Vê só o próprio ponto.'],
    ['GESTOR', 'Gestor', 'Vê a própria equipe e aprova os pedidos dela.'],
    ['RH', 'RH', 'Vê e administra a empresa toda.'],
  ];
  return (
    <section className="cartao" aria-labelledby="titulo-perfil">
      <div className="cartao-cabecalho"><div><h2 id="titulo-perfil">Perfil e equipe</h2><p>Quem aprova os pedidos desta pessoa.</p></div></div>
      <div className="cartao-corpo empilhar">
        <fieldset className="opcoes-perfil" disabled={souEu}>
          <legend>Perfil de acesso{souEu && ' (você não muda o próprio perfil)'}</legend>
          {PERFIS.map(([valor, rotulo, ajuda]) => (
            <label key={valor} className="opcao-perfil">
              <input type="radio" name="perfil" checked={colaborador.perfil === valor}
                onChange={() => void executar(() => api.definirPerfil(colaborador.id, valor), `Perfil alterado para ${rotulo}. Vale no próximo login.`)} />
              <span><strong>{rotulo}</strong><small>{ajuda}</small></span>
            </label>
          ))}
        </fieldset>
        <Seletor rotulo="Gestor da equipe" valor={colaborador.gestorId ?? ''} comBusca={gestores.length > 6}
          opcoes={[{ valor: '', rotulo: 'Sem gestor', detalhe: 'Só o RH aprova os pedidos', icone: <IconePessoas /> },
            ...gestores.map((g) => ({ valor: g.id, rotulo: g.nome, detalhe: `Matrícula ${g.matricula}`, icone: <Avatar nome={g.nome} tamanho="p" /> }))]}
          aoMudar={(v) => void executar(() => api.definirGestor(colaborador.id, v || null), v ? 'Gestor definido.' : 'Sem gestor: só o RH aprova os pedidos.')} />
        {!gestores.length && <p className="ajuda">Para escolher um gestor, mude antes o perfil de alguém para "Gestor".</p>}
        {colaborador.perfil === 'GESTOR' && (
          <p className="nota">{equipe.length ? `Equipe: ${equipe.map((x) => x.nome.split(' ')[0]).join(', ')}.` : 'Ainda sem ninguém na equipe.'}</p>
        )}
        {msg && <Mensagem tipo={msg.tipo}>{msg.texto}</Mensagem>}
      </div>
    </section>
  );
}

/** Férias, atestados e fechamentos de uma pessoa da equipe. RH e gestor lançam ausência já aprovada. */
function AusenciasDoColaborador({ colaborador }: { colaborador: Colaborador }) {
  const fuso = useFuso();
  const consultas = useQueryClient();
  const sessao = useSessao();
  const [lancando, setLancando] = useState(false);
  const ausencias = useQuery({ queryKey: ['ausencias-de', colaborador.id], queryFn: () => api.ausenciasDe(colaborador.id) });
  const fechamentos = useQuery({ queryKey: ['fechamentos-de', colaborador.id], queryFn: () => api.fechamentosDe(colaborador.id) });
  const souEu = colaborador.id === sessao?.colaboradorId;
  return (
    <div className="grade-2">
      <section className="cartao" aria-labelledby="titulo-aus-colab">
        <div className="cartao-cabecalho">
          <div><h2 id="titulo-aus-colab">Férias e ausências</h2><p>Dias aprovados não contam como falta.</p></div>
          {!souEu && !colaborador.dataDesligamento && <button type="button" className="botao pequeno" onClick={() => setLancando(true)}><IconeMais />Lançar</button>}
        </div>
        <div className="cartao-corpo grade-ausencias uma-coluna">
          {(ausencias.data ?? []).map((a) => <CartaoAusencia key={a.id} a={a} fuso={fuso} />)}
          {ausencias.data?.length === 0 && <Vazio icone={<IconeCalendario />}>Nenhuma ausência registrada.</Vazio>}
        </div>
      </section>
      <section className="cartao" aria-labelledby="titulo-fech-colab">
        <div className="cartao-cabecalho"><div><h2 id="titulo-fech-colab">Meses fechados</h2><p>Banco de horas e o "de acordo" de cada mês.</p></div></div>
        <ul className="historico-fech cartao-corpo">
          {(fechamentos.data ?? []).map((f) => {
            const [rotulo, tom] = ROTULO_SITUACAO_FECHAMENTO[f.situacao];
            return (
              <li key={f.id}>
                <strong>{maiuscula(nomeCompetencia(f.competencia))}</strong>
                <span className={`delta ${f.saldoPeriodoMin < 0 ? 'negativo' : f.saldoPeriodoMin > 0 ? 'positivo' : 'neutro'}`}>{saldo(f.saldoPeriodoMin)}</span>
                <span className="nota">banco {saldo(f.saldoFinalMin)}</span>
                <span className={`selo ${tom}`}>{rotulo}</span>
                {f.contestacao && <span className="contestacao">“{f.contestacao}”</span>}
              </li>
            );
          })}
          {fechamentos.data?.length === 0 && <Vazio icone={<IconeCadeado />}>Nenhum mês fechado ainda.</Vazio>}
        </ul>
      </section>
      {lancando && (
        <FormAusencia titulo={`Lançar ausência · ${colaborador.nome.split(' ')[0]}`} colaboradores={[colaborador]} aoFechar={() => setLancando(false)}
          aoEnviar={async (p) => {
            await api.lancarAusencia(colaborador.id, p);
            setLancando(false);
            await consultas.invalidateQueries({ queryKey: ['ausencias-de', colaborador.id] });
            await consultas.invalidateQueries({ queryKey: ['espelho'] });
          }} />
      )}
    </div>
  );
}

/**
 * Cabeçalho do colaborador: identidade à esquerda (nome, cargo, selos de perfil, equipe e rosto) e, embaixo, os
 * fatos em blocos legíveis num relance: tempo de casa, entrada prevista, jornada, banco de horas e o agora.
 */
function CabecalhoColaborador({ c, gestor }: { c: Colaborador; gestor?: Colaborador }) {
  const fuso = useFuso();
  const hojeData = hoje(fuso);
  const status = useQuery({ queryKey: ['status'], queryFn: api.status, refetchInterval: 30_000, enabled: !c.dataDesligamento });
  const fechamentos = useQuery({ queryKey: ['fechamentos-de', c.id], queryFn: () => api.fechamentosDe(c.id) });
  const agora = status.data?.find((s) => s.colaboradorId === c.id);
  const banco = fechamentos.data?.[0];
  const ESTADO: Record<string, [string, string, ReactNode]> = {
    TRABALHANDO: ['Trabalhando', 'trabalhando', <IconeAtividade />], EM_ALMOCO: ['Em intervalo', 'almoco', <IconeCafe />],
    ENCERRADO: ['Encerrou o dia', 'encerrado', <IconeSair />], SEM_REGISTRO_HOJE: ['Sem registro hoje', 'sem', <IconeRelogio />],
  };
  const [rotuloAgora, classeAgora, iconeAgora] = agora ? ESTADO[agora.estado]! : ['—', 'sem', <IconeRelogio />];
  return (
    <section className="heroi perfil-colab" aria-label="Perfil">
      <div className="perfil-topo">
        <span className={`avatar-anel${c.dataDesligamento ? ' inativo' : ''}`}><Avatar nome={c.nome} tamanho="g" /></span>
        <div className="perfil-identidade">
          <span className="heroi-rotulo">Matrícula {c.matricula}{c.cargo ? ` · ${c.cargo}` : ''}</span>
          <h1>{c.nome}</h1>
          <div className="perfil-selos">
            {c.dataDesligamento ? <span className="selo-heroi">Desligado em {dataBr(c.dataDesligamento)}</span> : <span className="selo-heroi ativo"><IconeCheck />Ativo</span>}
            <span className="selo-heroi"><IconeEstrela />{c.perfil === 'RH' ? 'RH' : c.perfil === 'GESTOR' ? 'Gestor de equipe' : 'Colaborador'}</span>
            {gestor && <span className="selo-heroi"><IconePessoas />Equipe de {gestor.nome.split(' ')[0]}</span>}
            <span className={`selo-heroi${c.facial ? ' ativo' : ''}`}><IconeRosto />{c.facial ? 'Rosto cadastrado' : 'Sem rosto'}</span>
          </div>
        </div>
      </div>
      <dl className="perfil-fatos">
        <div>
          <dt><IconeCalendario />Na empresa há</dt>
          <dd>{tempoDeCasa(c.dataAdmissao, hojeData)}</dd>
          <small>desde {dataBr(c.dataAdmissao)}</small>
        </div>
        <div>
          <dt><IconeRelogio />Entrada prevista</dt>
          <dd>{c.entradaPrevista ? c.entradaPrevista.slice(0, 5) : 'Da escala'}</dd>
          <small>tolerância de 5 min</small>
        </div>
        <div>
          <dt><IconeMaleta />Escala</dt>
          <dd>{ESCALAS[c.escala]?.curto ?? c.escalaDescricao}</dd>
          <small>{ESCALAS[c.escala]?.detalhe}</small>
        </div>
        <div>
          <dt><IconeCofre />Banco de horas</dt>
          <dd className={banco ? (banco.saldoFinalMin < 0 ? 'negativo' : banco.saldoFinalMin > 0 ? 'positivo' : '') : ''}>{banco ? saldo(banco.saldoFinalMin) : '—'}</dd>
          <small>{banco ? `até ${nomeCompetencia(banco.competencia)}` : 'nenhum mês fechado'}</small>
        </div>
        {!c.dataDesligamento && (
          <div>
            <dt><IconeAtividade />Agora</dt>
            <dd className="fato-agora"><span className={`agora-icone ${classeAgora}`} aria-hidden="true">{iconeAgora}</span>{rotuloAgora}</dd>
            <small>{agora?.ultimaMarcacao ? `última marcação ${hora(agora.ultimaMarcacao, fuso)}` : 'nenhuma marcação hoje'}</small>
          </div>
        )}
      </dl>
    </section>
  );
}
