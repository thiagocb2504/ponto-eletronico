import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { Mensagem, Vazio, useTitulo } from '../componentes/comuns';
import { Seletor } from '../componentes/Seletor';
import { IconeCheck, IconeDownload, IconeEscudoLgpd, IconeInfo, IconeX } from '../componentes/icones';
import { api } from '../nucleo/api';
import { dataBr, dataHora, mensagemDeErro } from '../nucleo/formato';
import { ehRh, useFuso, useSessao } from '../nucleo/sessao';
import { PedidoLgpd, TipoPedidoLgpd } from '../nucleo/tipos';

const TIPOS: { valor: TipoPedidoLgpd; rotulo: string; detalhe: string }[] = [
  { valor: 'ACESSO', rotulo: 'Ver meus dados', detalhe: 'Cópia de tudo o que o sistema guarda sobre você' },
  { valor: 'CORRECAO', rotulo: 'Corrigir um dado', detalhe: 'Nome, cargo, CPF ou outro dado errado' },
  { valor: 'ELIMINACAO', rotulo: 'Eliminar um dado', detalhe: 'O que não for obrigação legal (ex.: cadastro facial)' },
  { valor: 'PORTABILIDADE', rotulo: 'Levar meus dados', detalhe: 'Arquivo em formato aberto para outro serviço' },
  { valor: 'INFORMACAO', rotulo: 'Com quem os dados são compartilhados', detalhe: 'Contador, folha, órgãos públicos' },
  { valor: 'REVOGACAO', rotulo: 'Retirar um consentimento', detalhe: 'Ex.: login pelo rosto' },
  { valor: 'CONFIRMACAO', rotulo: 'Outro pedido', detalhe: 'Qualquer dúvida sobre os seus dados' },
];
const ROTULO_TIPO = Object.fromEntries(TIPOS.map((t) => [t.valor, t.rotulo])) as Record<TipoPedidoLgpd, string>;
const SITUACAO: Record<PedidoLgpd['situacao'], [string, string]> = {
  ABERTA: ['Aguardando o RH', 'alerta'], ATENDIDA: ['Atendido', 'sucesso'], RECUSADA: ['Não atendido', 'perigo'],
};

/** Política resumida, pedidos do titular (LGPD art. 18) e, para o RH, a fila de pedidos com prazo (ADR 0021). */
export function Privacidade() {
  useTitulo('Privacidade');
  const rh = ehRh(useSessao());
  return (
    <div className="pagina">
      <div className="topo-pagina">
        <div><h1>Privacidade</h1><p>O que o sistema guarda sobre você, por quê, e como pedir acesso, correção ou eliminação.</p></div>
      </div>
      <Termos />
      <div className="grade-2">
        <MeusPedidos />
        <Politica />
      </div>
      {rh && <PedidosDaEmpresa />}
    </div>
  );
}

function Termos() {
  const consultas = useQueryClient();
  const termos = useQuery({ queryKey: ['termos'], queryFn: api.termos });
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState('');

  async function baixar() {
    setBaixando(true);
    setErro('');
    try {
      await api.baixarMeusDados();
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setBaixando(false);
    }
  }

  return (
    <section className="heroi privacidade-heroi" aria-labelledby="titulo-meus-dados">
      <div className="empilhar">
        <span className="heroi-rotulo linha"><IconeEscudoLgpd />LGPD · Lei 13.709/2018</span>
        <h2 id="titulo-meus-dados">Seus dados, na hora</h2>
        <p>Baixe agora uma cópia de tudo o que guardamos sobre você, em JSON (formato aberto). Senha, PIN, RG e rosto
          não vêm: só guardamos versões que não dá para desfazer.</p>
        <div className="linha envolver">
          <button type="button" className="botao acao" disabled={baixando} onClick={() => void baixar()}><IconeDownload />{baixando ? 'Preparando…' : 'Baixar meus dados'}</button>
          {termos.data && !termos.data.aceito && (
            <button type="button" className="botao" onClick={() => void api.aceitarTermos(termos.data!.versao).then((r) => consultas.setQueryData(['termos'], r))}>
              <IconeCheck />Li e concordo com a política (versão {termos.data.versao})
            </button>
          )}
          {termos.data?.aceito && <span className="selo-heroi ativo"><IconeCheck />Política aceita (versão {termos.data.versao})</span>}
        </div>
        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
      </div>
    </section>
  );
}

function MeusPedidos() {
  const consultas = useQueryClient();
  const fuso = useFuso();
  const pedidos = useQuery({ queryKey: ['pedidos-lgpd'], queryFn: api.meusPedidosLgpd });
  const [tipo, setTipo] = useState<TipoPedidoLgpd>('CORRECAO');
  const [descricao, setDescricao] = useState('');
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setMsg(null);
    try {
      const p = await api.pedirLgpd(tipo, descricao.trim());
      setDescricao('');
      await consultas.invalidateQueries({ queryKey: ['pedidos-lgpd'] });
      setMsg({ tipo: 'ok', texto: `Pedido registrado. O RH responde até ${dataBr(p.prazo.slice(0, 10))}.` });
    } catch (er) {
      setMsg({ tipo: 'erro', texto: mensagemDeErro(er) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="cartao" aria-labelledby="titulo-pedidos">
      <div className="cartao-cabecalho"><div><h2 id="titulo-pedidos">Fazer um pedido ao RH</h2>
        <p>Resposta em até 15 dias (LGPD art. 19). Fica registrado, com a resposta.</p></div></div>
      <form className="cartao-corpo empilhar" onSubmit={enviar}>
        <Seletor rotulo="O que você quer" valor={tipo} aoMudar={setTipo} opcoes={TIPOS} />
        <label>Explique<textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={3} maxLength={1000}
          placeholder="Ex.: meu cargo aparece como Estagiário, mas sou Analista desde março." /></label>
        <div className="linha"><button type="submit" className="botao primario" disabled={!descricao.trim() || enviando}>{enviando ? 'Enviando…' : 'Enviar pedido'}</button></div>
        {msg && <Mensagem tipo={msg.tipo}>{msg.texto}</Mensagem>}
      </form>
      <ul className="lista-pedidos-lgpd">
        {(pedidos.data ?? []).map((p) => (
          <li key={p.id}>
            <div className="linha entre"><strong>{ROTULO_TIPO[p.tipo]}</strong><span className={`selo ${SITUACAO[p.situacao][1]}`}>{SITUACAO[p.situacao][0]}</span></div>
            <p>{p.descricao}</p>
            <small>{dataHora(p.criadaEm, fuso)}{p.situacao === 'ABERTA' ? ` · prazo ${dataBr(p.prazo.slice(0, 10))}` : ''}</small>
            {p.resposta && <blockquote>{p.resposta}</blockquote>}
          </li>
        ))}
      </ul>
      {pedidos.data?.length === 0 && <Vazio icone={<IconeInfo />}>Nenhum pedido feito.</Vazio>}
    </section>
  );
}

function Politica() {
  return (
    <section className="cartao" aria-labelledby="titulo-politica">
      <div className="cartao-cabecalho"><div><h2 id="titulo-politica">Política de privacidade, em resumo</h2>
        <p>A empresa é a controladora dos dados; este sistema é o operador.</p></div></div>
      <dl className="cartao-corpo politica">
        <div><dt>O que guardamos</dt><dd>Nome, e-mail, matrícula, cargo, CPF (cifrado), marcações de ponto com NSR, ajustes, ausências,
          fechamentos e os computadores autorizados. Rosto só se você cadastrar, e só como números (nunca a foto).</dd></div>
        <div><dt>Por quê</dt><dd>Cumprir a lei trabalhista (CLT art. 74 e Portaria MTP 671/2021) e calcular a sua jornada.</dd></div>
        <div><dt>O que nunca guardamos</dt><dd>Tela, teclas, sites, conteúdo, fotos e o caminho que você faz. No celular, só a distância até a área, na hora da marcação.</dd></div>
        <div><dt>Por quanto tempo</dt><dd>Marcações e espelhos: o prazo que a lei trabalhista exige (em definição com o jurídico). Rosto: eliminado no desligamento ou quando você pedir.</dd></div>
        <div><dt>Quem vê</dt><dd>Você, o RH e o seu gestor (só a equipe dele). A folha e o contador recebem os totais do mês.</dd></div>
        <div><dt>Segurança</dt><dd>Senha, PIN e RG só com hash Argon2id; CPF e rosto cifrados com AES-256; tudo pela internet com HTTPS; registro de auditoria.</dd></div>
      </dl>
    </section>
  );
}

function PedidosDaEmpresa() {
  const consultas = useQueryClient();
  const fuso = useFuso();
  const pedidos = useQuery({ queryKey: ['pedidos-lgpd-empresa'], queryFn: api.pedidosLgpdEmpresa });
  const [respondendo, setRespondendo] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');
  const abertos = (pedidos.data ?? []).filter((p) => p.situacao === 'ABERTA');
  const agora = Date.now();

  async function responder(id: string, atendida: boolean) {
    setErro('');
    try {
      await api.responderLgpd(id, atendida, texto.trim());
      setRespondendo(null);
      setTexto('');
      await consultas.invalidateQueries({ queryKey: ['pedidos-lgpd-empresa'] });
    } catch (e) {
      setErro(mensagemDeErro(e));
    }
  }

  return (
    <section className="cartao" aria-labelledby="titulo-pedidos-empresa">
      <div className="cartao-cabecalho"><div><h2 id="titulo-pedidos-empresa">Pedidos dos titulares</h2>
        <p>{abertos.length ? `${abertos.length} aguardando resposta. Prazo legal: 15 dias.` : 'Nenhum pedido aguardando.'}</p></div></div>
      <div className="tabela-rolagem">
        <table className="tabela responsiva">
          <thead><tr><th>Pessoa</th><th>Pedido</th><th>Prazo</th><th>Situação</th><th /></tr></thead>
          <tbody>
            {(pedidos.data ?? []).map((p) => {
              const vencido = p.situacao === 'ABERTA' && Date.parse(p.prazo) < agora;
              return (
                <tr key={p.id}>
                  <td data-rotulo="Pessoa"><strong>{p.nome}</strong><br /><small className="nota">{dataHora(p.criadaEm, fuso)}</small></td>
                  <td data-rotulo="Pedido"><strong>{ROTULO_TIPO[p.tipo]}</strong><br />{p.descricao}
                    {p.resposta && <><br /><small className="nota">Resposta: {p.resposta}</small></>}
                    {respondendo === p.id && (
                      <div className="empilhar resposta-lgpd">
                        <label>Resposta ao titular<textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={2000} autoFocus /></label>
                        <div className="linha envolver">
                          <button type="button" className="botao primario pequeno" disabled={!texto.trim()} onClick={() => void responder(p.id, true)}><IconeCheck />Atendido</button>
                          <button type="button" className="botao perigo pequeno" disabled={!texto.trim()} onClick={() => void responder(p.id, false)}><IconeX />Não atendido</button>
                          <button type="button" className="botao fantasma pequeno" onClick={() => setRespondendo(null)}>Cancelar</button>
                        </div>
                        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
                      </div>
                    )}
                  </td>
                  <td data-rotulo="Prazo" className="num">{dataBr(p.prazo.slice(0, 10))}{vencido && <span className="selo perigo">vencido</span>}</td>
                  <td data-rotulo="Situação"><span className={`selo ${SITUACAO[p.situacao][1]}`}>{SITUACAO[p.situacao][0]}</span></td>
                  <td>{p.situacao === 'ABERTA' && respondendo !== p.id && (
                    <button type="button" className="botao pequeno" onClick={() => { setRespondendo(p.id); setTexto(''); }}>Responder</button>
                  )}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {pedidos.data?.length === 0 && <Vazio icone={<IconeEscudoLgpd />}>Nenhum pedido ainda.</Vazio>}
    </section>
  );
}
