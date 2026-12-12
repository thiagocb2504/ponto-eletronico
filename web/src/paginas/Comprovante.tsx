import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Mensagem, useTitulo } from '../componentes/comuns';
import { IconeDownload, IconeEsquerda, IconeImpressora, IconeRecibo } from '../componentes/icones';
import { api } from '../nucleo/api';
import { ROTULO_REGISTRO, maiuscula, mensagemDeErro } from '../nucleo/formato';

/**
 * Comprovante de Registro de Ponto do Trabalhador (Portaria MTP 671/2021, arts. 79 e 80): empregador (CNPJ e
 * CNO/CAEPF), local de prestação, número do programa no INPI, nome e CPF, data e horário, NSR e o hash SHA-256 da
 * marcação. "Baixar PDF" traz o arquivo oficial, assinado em PAdES quando há certificado configurado.
 */
export function Comprovante() {
  useTitulo('Comprovante de marcação');
  const { id = '' } = useParams();
  const [busca] = useSearchParams();
  const navegar = useNavigate();
  const daEquipe = busca.get('equipe') === '1';
  const c = useQuery({ queryKey: ['comprovante', id, daEquipe], queryFn: () => (daEquipe ? api.comprovanteEquipe(id) : api.comprovante(id)) });
  const [pdf, setPdf] = useState<{ tipo: 'ok' | 'aviso' | 'erro'; texto: string } | null>(null);
  const [baixando, setBaixando] = useState(false);

  async function baixarPdf() {
    if (!c.data) return;
    setBaixando(true);
    try {
      const r = await (daEquipe ? api.comprovanteEquipePdf(id, c.data.nsr) : api.comprovantePdf(id, c.data.nsr));
      setPdf(r.assinado ? { tipo: 'ok', texto: 'PDF assinado digitalmente baixado.' }
        : { tipo: 'aviso', texto: 'PDF baixado sem assinatura digital: o certificado ICP-Brasil ainda não foi configurado.' });
    } catch (e) {
      setPdf({ tipo: 'erro', texto: mensagemDeErro(e) });
    } finally {
      setBaixando(false);
    }
  }

  if (c.error) return <div className="pagina"><Mensagem tipo="erro">{mensagemDeErro(c.error)}</Mensagem></div>;
  const d = c.data;
  const fmt = (o: Intl.DateTimeFormatOptions, iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: d!.fusoHorario, ...o }).format(new Date(iso));

  return (
    <div className="pagina pagina-comprovante">
      <div className="linha entre nao-imprimir">
        <button type="button" className="botao fantasma" onClick={() => navegar(-1)}><IconeEsquerda />Voltar</button>
        <div className="linha">
          <button type="button" className="botao" disabled={!d} onClick={() => window.print()}><IconeImpressora />Imprimir</button>
          <button type="button" className="botao primario" disabled={!d || baixando} onClick={() => void baixarPdf()}><IconeDownload />{baixando ? 'Gerando…' : 'Baixar PDF'}</button>
        </div>
      </div>
      {pdf && <div className="nao-imprimir"><Mensagem tipo={pdf.tipo}>{pdf.texto}</Mensagem></div>}

      {!d ? <div className="esqueleto esqueleto-recibo" /> : (
        <article className="recibo" aria-labelledby="titulo-recibo">
          <header className="recibo-topo">
            <span className="recibo-selo"><IconeRecibo /></span>
            <div>
              <h1 id="titulo-recibo">Comprovante de Registro de Ponto do Trabalhador</h1>
              <p>Portaria MTP nº 671/2021 · REP-P {d.inpi ? `· INPI ${d.inpi}` : '· registro no INPI em andamento'}</p>
            </div>
          </header>

          <div className="recibo-hora">
            <span className="recibo-tipo">{ROTULO_REGISTRO[d.tipo]}</span>
            <strong>{fmt({ hour: '2-digit', minute: '2-digit' }, d.momento)}</strong>
            <span>{maiuscula(fmt({ weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }, d.momento))}</span>
          </div>

          <dl className="recibo-dados">
            <div><dt>NSR</dt><dd className="mono">{String(d.nsr).padStart(9, '0')}</dd></div>
            <div><dt>Data e hora</dt><dd className="mono">{fmt({ day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }, d.momento)}</dd></div>
            <div className="largo"><dt>Empregador</dt><dd>{d.empresaNome}<small>CNPJ {d.cnpj}{d.cnoCaepf ? ` · ${d.cnoCaepf.length === 12 ? 'CNO' : 'CAEPF'} ${d.cnoCaepf}` : ''}</small></dd></div>
            <div className="largo"><dt>Local de prestação de serviços</dt><dd>{d.localPrestacao ?? 'Não informado pelo RH'}</dd></div>
            <div className="largo"><dt>Trabalhador</dt><dd>{d.colaboradorNome}<small>{d.cpf ? `CPF ${d.cpf} · ` : 'CPF não informado ao RH · '}Matrícula {d.matricula}</small></dd></div>
            <div><dt>Origem</dt><dd>{d.origem === 'RH' ? 'Incluída por ajuste aprovado' : d.origem === 'CELULAR' ? 'Celular (liberado pelo RH)' : 'Navegador autorizado'}{d.offline ? ' · enviada depois, sem rede' : ''}</dd></div>
            <div><dt>Recebido pelo servidor</dt><dd className="mono">{fmt({ day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }, d.recebidoEm)}</dd></div>
          </dl>

          <footer className="recibo-rodape">
            <span>Código hash (SHA-256)</span>
            {d.hash ? <strong className="mono recibo-hash">{d.hash}</strong> : <strong className="mono">{d.codigo}</strong>}
            <small>Horário no fuso {d.fusoHorario.replace('_', ' ')}. Guarde este comprovante.</small>
          </footer>
        </article>
      )}
    </div>
  );
}
