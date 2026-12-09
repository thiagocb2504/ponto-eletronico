import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Avatar, Mensagem, Vazio, useTitulo } from '../componentes/comuns';
import { Espelho } from '../componentes/Espelho';
import { IconeCalendario, IconeChave, IconeComputador, IconeEsquerda, IconeMaleta } from '../componentes/icones';
import { api } from '../nucleo/api';
import { dataBr, dataHora, hoje, mensagemDeErro, resumoJornada } from '../nucleo/formato';
import { useFuso } from '../nucleo/sessao';
import { Colaborador, DispositivoCriado, SistemaOperacional, TipoCredencial } from '../nucleo/tipos';
import { Dica } from '../componentes/Dica';

type Aba = 'espelho' | 'acesso' | 'computadores' | 'desligamento';

/** Página de um colaborador: espelho, credenciais, computadores autorizados e desligamento (RF08, RF09). */
export function ColaboradorDetalhe() {
  const { id = '' } = useParams();
  const [aba, setAba] = useState<Aba>('espelho');
  const colaboradores = useQuery({ queryKey: ['colaboradores'], queryFn: api.colaboradores });
  const c = colaboradores.data?.find((x) => x.id === id);
  useTitulo(c?.nome ?? 'Colaborador');

  if (colaboradores.error) return <div className="pagina"><Mensagem tipo="erro">{mensagemDeErro(colaboradores.error)}</Mensagem></div>;
  if (colaboradores.isLoading) return <div className="pagina"><div className="esqueleto esqueleto-pessoa" /></div>;
  if (!c) return <div className="pagina"><Mensagem tipo="erro">Colaborador não encontrado.</Mensagem></div>;

  const abas: [Aba, string][] = [['espelho', 'Espelho de ponto'], ['acesso', 'Acesso'], ['computadores', 'Computadores']];
  if (!c.dataDesligamento) abas.push(['desligamento', 'Desligamento']);

  return (
    <div className="pagina">
      <Link to="/colaboradores" className="voltar"><IconeEsquerda />Colaboradores</Link>
      <section className="heroi perfil" aria-label="Perfil">
        <Avatar nome={c.nome} tamanho="g" />
        <div className="identidade">
          <span className="heroi-rotulo">Matrícula {c.matricula}</span>
          <h1>{c.nome}</h1>
          <div className="meta">
            {c.cargo && <span><IconeMaleta />{c.cargo}</span>}
            <span><IconeCalendario />Admissão {dataBr(c.dataAdmissao)}</span>
            {c.entradaPrevista && <span>Entrada prevista {c.entradaPrevista.slice(0, 5)}</span>}
            <span>{resumoJornada(c.cargaDiariaMinutos, c.diasTrabalho)}</span>
          </div>
        </div>
        {c.dataDesligamento ? <span className="selo">Desligado em {dataBr(c.dataDesligamento)}</span> : <span className="selo sucesso">Ativo</span>}
      </section>

      <div className="abas" role="tablist" aria-label="Seções do colaborador">
        {abas.map(([valor, rotulo]) => (
          <button key={valor} type="button" role="tab" aria-selected={aba === valor} onClick={() => setAba(valor)}>{rotulo}</button>
        ))}
      </div>

      {aba === 'espelho' && <Espelho colaboradorId={c.id} />}
      {aba === 'acesso' && <div className="grade-2"><Acesso colaborador={c} /><Facial colaborador={c} /></div>}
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

function Acesso({ colaborador }: { colaborador: Colaborador }) {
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
        <p>Usado para entrar no computador autorizado. Guardamos só o hash (Argon2id): nem o RH vê o valor depois.</p></div></div>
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
        <p className="ajuda">PIN: 4 a 8 dígitos, sem repetir um só dígito. O rosto é cadastrado pelo próprio colaborador, em "Meu rosto", depois de entrar com o PIN.</p>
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
                <span className="ajuste-icone inclusao"><IconeComputador /></span>
                <div><strong className="mono">{d.serial}</strong><div className="nota">{d.sistema === 'WINDOWS' ? 'Windows 11' : 'Ubuntu 24.04'} · última vez aberto {dataHora(d.ultimoHeartbeat, fuso)}</div></div>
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
              <label>Sistema<select value={sistema} onChange={(e) => setSistema(e.target.value as SistemaOperacional)}><option value="WINDOWS">Windows 11</option><option value="UBUNTU">Ubuntu 24.04</option></select></label>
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
          <label>Último dia de trabalho<input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} /> Confirmo o desligamento</label>
        <div><button type="submit" className="botao perigo" disabled={!data || !confirmo || ocupado}>Desligar colaborador</button></div>
        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
      </form>
    </section>
  );
}
