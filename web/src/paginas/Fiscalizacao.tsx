import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useEffect, useState } from 'react';
import { Mensagem, useTitulo } from '../componentes/comuns';
import { CampoData } from '../componentes/CamposDataHora';
import { DicaInfo } from '../componentes/Dica';
import { IconeCheck, IconeDocumento, IconeDownload, IconeEscudo, IconeLocal, IconeX } from '../componentes/icones';
import { api } from '../nucleo/api';
import { hoje, inicioDoMes, mensagemDeErro, somarDias } from '../nucleo/formato';
import { useFuso } from '../nucleo/sessao';

type Aviso = { tipo: 'ok' | 'aviso' | 'erro'; texto: string } | null;

/**
 * Portaria MTP 671/2021 (REP-P): o que falta para o programa estar em ordem, os dados do empregador que vão no AFD
 * e no comprovante, e os arquivos que a fiscalização pede (AFD e AEJ, cada um com a assinatura .p7s). ADR 0019.
 */
export function Fiscalizacao() {
  useTitulo('Fiscalização');
  const fuso = useFuso();
  const situacao = useQuery({ queryKey: ['situacao-rep'], queryFn: api.situacaoRep });
  const s = situacao.data;
  const itens = s ? [
    { ok: s.inpiInformado, rotulo: 'Registro do programa no INPI', detalhe: s.inpiInformado ? `nº ${s.inpi}` : 'Configure PONTO_REP_INPI quando o registro sair' },
    { ok: s.certificadoConfigurado, rotulo: 'Certificado ICP-Brasil', detalhe: s.certificadoConfigurado ? 'AFD, AEJ e comprovantes saem assinados' : 'Sem ele, os arquivos saem sem assinatura' },
    { ok: s.localInformado, rotulo: 'Local de prestação de serviços', detalhe: s.localInformado ? 'Aparece no AFD e no comprovante' : 'Preencha abaixo' },
    { ok: s.colaboradoresSemCpf === 0, rotulo: 'CPF de todos os ativos', detalhe: s.colaboradoresSemCpf === 0 ? 'Todos informados' : `${s.colaboradoresSemCpf} sem CPF` },
  ] : [];
  const prontos = itens.filter((i) => i.ok).length;

  return (
    <div className="pagina">
      <div className="topo-pagina">
        <div>
          <h1>Fiscalização</h1>
          <p>Portaria MTP nº 671/2021: ponto por programa (REP-P), arquivos AFD e AEJ e comprovante do trabalhador.</p>
        </div>
      </div>

      <section className="heroi fiscal-heroi" aria-labelledby="titulo-situacao">
        <div className="fiscal-topo">
          <span className="heroi-rotulo"><IconeEscudo />Situação do REP-P</span>
          <h2 id="titulo-situacao">{!s ? 'Conferindo…' : prontos === itens.length ? 'Tudo em ordem' : `${prontos} de ${itens.length} itens prontos`}</h2>
          {s && (
            <div className="fiscal-medidor" role="meter" aria-valuemin={0} aria-valuemax={itens.length} aria-valuenow={prontos} aria-label="Itens prontos">
              {itens.map((i) => <span key={i.rotulo} className={i.ok ? 'pronto' : ''} />)}
            </div>
          )}
        </div>
        <ul className="fiscal-itens">
          {itens.map((i) => (
            <li key={i.rotulo} className={i.ok ? 'ok' : 'falta'}>
              <span className="fiscal-marca" aria-hidden="true">{i.ok ? <IconeCheck /> : <IconeX />}</span>
              <div><strong>{i.rotulo}</strong><small>{i.detalhe}</small></div>
              <span className="sr-only">{i.ok ? 'pronto' : 'pendente'}</span>
            </li>
          ))}
        </ul>
        {situacao.error && <Mensagem tipo="erro">{mensagemDeErro(situacao.error)}</Mensagem>}
      </section>

      <div className="grade-2">
        <Arquivos fuso={fuso} assinado={!!s?.certificadoConfigurado} />
        <Empregador />
      </div>

      <section className="cartao" aria-labelledby="titulo-fora-do-sistema">
        <div className="cartao-cabecalho"><div><h2 id="titulo-fora-do-sistema">O que não depende do sistema</h2>
          <p>Passos com o jurídico e o contador antes de usar o ponto para valer.</p></div></div>
        <ul className="cartao-corpo lista-passos">
          <li><strong>Registro no INPI</strong> do programa, em nome de quem o desenvolve. O número vai no cabeçalho do AFD e no comprovante.</li>
          <li><strong>Atestado técnico e termo de responsabilidade</strong> do desenvolvedor, entregues ao empregador.</li>
          <li><strong>Certificado ICP-Brasil</strong> (e-CNPJ) para assinar AFD, AEJ e comprovantes. Fica no servidor, fora do banco e do git.</li>
          <li><strong>Acordo ou convenção coletiva</strong> para escalas como 12x36 e banco de horas, quando a lei exigir.</li>
        </ul>
      </section>
    </div>
  );
}

/** Período e download do AFD (marcações com NSR e hash) e do AEJ (jornada tratada, com ajustes e ausências). */
function Arquivos({ fuso, assinado }: { fuso: string; assinado: boolean }) {
  const hojeData = hoje(fuso);
  const [de, setDe] = useState(inicioDoMes(hojeData));
  const [ate, setAte] = useState(hojeData);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [baixando, setBaixando] = useState<'afd' | 'aej' | null>(null);
  const valido = de && ate && de <= ate && somarDias(de, 366) >= ate;

  async function baixar(qual: 'afd' | 'aej') {
    setBaixando(qual);
    setAviso(null);
    try {
      const r = await (qual === 'afd' ? api.baixarAfd(de, ate) : api.baixarAej(de, ate));
      setAviso(r.assinado
        ? { tipo: 'ok', texto: `${qual.toUpperCase()} baixado com a assinatura .p7s.` }
        : { tipo: 'aviso', texto: `${qual.toUpperCase()} baixado SEM assinatura: serve para conferir, não para entregar à fiscalização.` });
    } catch (e) {
      setAviso({ tipo: 'erro', texto: mensagemDeErro(e) });
    } finally {
      setBaixando(null);
    }
  }

  return (
    <section className="cartao" aria-labelledby="titulo-arquivos">
      <div className="cartao-cabecalho"><div><h2 id="titulo-arquivos" className="linha"><IconeDocumento />Arquivos para a fiscalização</h2>
        <p>Cada um vem num .zip com o arquivo de texto e a assinatura digital.</p></div></div>
      <div className="cartao-corpo empilhar">
        <div className="grade-form">
          <CampoData rotulo="De" valor={de} aoMudar={setDe} max={hojeData} obrigatorio />
          <CampoData rotulo="Até" valor={ate} aoMudar={setAte} min={de} max={hojeData} inicioIntervalo={de} obrigatorio />
        </div>
        <div className="arquivos-fiscal">
          <div className="arquivo-fiscal">
            <div><strong className="linha">AFD<DicaInfo sobre="AFD" conteudo="Arquivo-Fonte de Dados (leiaute 004)" detalhe="Todas as marcações originais em ordem de NSR, com o CPF e o hash SHA-256 encadeado, mais os registros de empregador e empregado." /></strong>
              <small>Marcações originais, como foram feitas</small></div>
            <button type="button" className="botao primario" disabled={!valido || !!baixando} onClick={() => void baixar('afd')}>
              <IconeDownload />{baixando === 'afd' ? 'Gerando…' : 'Baixar AFD'}</button>
          </div>
          <div className="arquivo-fiscal">
            <div><strong className="linha">AEJ<DicaInfo sobre="AEJ" conteudo="Arquivo Eletrônico de Jornada (leiaute 002)" detalhe="A jornada tratada: horário contratual de cada escala, marcações incluídas ou desconsideradas por ajuste (com o motivo), faltas e banco de horas." /></strong>
              <small>Jornada tratada, com ajustes e ausências</small></div>
            <button type="button" className="botao" disabled={!valido || !!baixando} onClick={() => void baixar('aej')}>
              <IconeDownload />{baixando === 'aej' ? 'Gerando…' : 'Baixar AEJ'}</button>
          </div>
        </div>
        {!assinado && <p className="nota">Sem certificado configurado, os arquivos saem com um LEIA-ME no lugar da assinatura.</p>}
        {aviso && <Mensagem tipo={aviso.tipo}>{aviso.texto}</Mensagem>}
      </div>
    </section>
  );
}

/** Dados do empregador. Cada alteração vira um registro tipo 2 no AFD (não dá para "editar o passado"). */
function Empregador() {
  const consultas = useQueryClient();
  const empresa = useQuery({ queryKey: ['empresa'], queryFn: api.empresa });
  const [dados, setDados] = useState({ nome: '', localPrestacao: '', cnoCaepf: '' });
  const [aviso, setAviso] = useState<Aviso>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (empresa.data) {
      setDados({ nome: empresa.data.nome, localPrestacao: empresa.data.localPrestacao ?? '', cnoCaepf: empresa.data.cnoCaepf ?? '' });
    }
  }, [empresa.data]);

  const cno = dados.cnoCaepf.replace(/\D/g, '');
  const valido = dados.nome.trim() && (!cno || cno.length === 12 || cno.length === 14);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setAviso(null);
    try {
      await api.atualizarEmpresa({ nome: dados.nome.trim(), localPrestacao: dados.localPrestacao.trim(), cnoCaepf: cno });
      await Promise.all([
        consultas.invalidateQueries({ queryKey: ['empresa'] }),
        consultas.invalidateQueries({ queryKey: ['situacao-rep'] }),
      ]);
      setAviso({ tipo: 'ok', texto: 'Dados salvos. A alteração entra no AFD como novo registro do empregador.' });
    } catch (er) {
      setAviso({ tipo: 'erro', texto: mensagemDeErro(er) });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="cartao" aria-labelledby="titulo-empregador">
      <div className="cartao-cabecalho"><div><h2 id="titulo-empregador" className="linha"><IconeLocal />Empregador</h2>
        <p>{empresa.data ? `CNPJ ${empresa.data.cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')}` : 'Carregando…'}</p></div></div>
      <form className="cartao-corpo empilhar" onSubmit={salvar}>
        <label>Razão social<input value={dados.nome} onChange={(e) => setDados({ ...dados, nome: e.target.value })} maxLength={150} required /></label>
        <label>Local de prestação de serviços<input value={dados.localPrestacao} onChange={(e) => setDados({ ...dados, localPrestacao: e.target.value })}
          maxLength={100} placeholder="Rua, número, bairro, cidade" /><span className="ajuda">Até 100 caracteres, como no leiaute do AFD.</span></label>
        <label>CNO ou CAEPF<input value={dados.cnoCaepf} onChange={(e) => setDados({ ...dados, cnoCaepf: e.target.value })} inputMode="numeric"
          placeholder="Só se a empresa tiver" /><span className="ajuda">CNO (obra) tem 12 dígitos; CAEPF (pessoa física), 14.</span></label>
        <div className="linha"><button type="submit" className="botao primario" disabled={!valido || salvando}><IconeCheck />{salvando ? 'Salvando…' : 'Salvar'}</button></div>
        {aviso && <Mensagem tipo={aviso.tipo}>{aviso.texto}</Mensagem>}
        {empresa.error && <Mensagem tipo="erro">{mensagemDeErro(empresa.error)}</Mensagem>}
      </form>
    </section>
  );
}
