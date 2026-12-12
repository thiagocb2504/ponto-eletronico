import { useQueryClient } from '@tanstack/react-query';
import { ChangeEvent, useState } from 'react';
import { api } from '../nucleo/api';
import { mensagemDeErro } from '../nucleo/formato';
import { ResultadoImportacao } from '../nucleo/tipos';
import { Mensagem } from './comuns';
import { Dica } from './Dica';
import { IconeCheck, IconeDownload, IconeTabela, IconeX } from './icones';

/** Lê o arquivo como UTF-8; se aparecer o caractere de substituição, tenta Windows-1252 (Excel antigo). */
async function lerTexto(arquivo: File): Promise<string> {
  const bytes = await arquivo.arrayBuffer();
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  return utf8.includes('�') ? new TextDecoder('windows-1252').decode(bytes) : utf8;
}

/**
 * Importar colaboradores de uma planilha (CSV salvo pelo Excel ou Google Planilhas). Primeiro mostra a prévia linha a
 * linha; só grava quando não há erro, e grava tudo ou nada. Depois, cada pessoa recebe o código de primeiro acesso.
 */
export function ImportarPlanilha({ aoFechar }: { aoFechar: () => void }) {
  const consultas = useQueryClient();
  const [csv, setCsv] = useState('');
  const [nomeArquivo, setNomeArquivo] = useState('');
  const [previa, setPrevia] = useState<ResultadoImportacao | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function escolher(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    if (!arquivo) return;
    setErro('');
    setPrevia(null);
    if (arquivo.size > 2_000_000) {
      setErro('Arquivo grande demais (máximo de 2 MB).');
      return;
    }
    const texto = await lerTexto(arquivo);
    setCsv(texto);
    setNomeArquivo(arquivo.name);
    await enviar(texto, false);
  }

  async function enviar(texto: string, gravar: boolean) {
    setOcupado(true);
    setErro('');
    try {
      const r = await api.importarColaboradores(texto, gravar);
      setPrevia(r);
      if (r.gravado) await consultas.invalidateQueries({ queryKey: ['colaboradores'] });
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="sobreposicao" onClick={aoFechar} role="presentation">
      <section className="gaveta gaveta-larga" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="titulo-importar">
        <div className="gaveta-cabecalho">
          <div><h2 id="titulo-importar">Importar planilha</h2><p>CSV salvo pelo Excel ou pelo Google Planilhas. Nada é gravado sem a sua confirmação.</p></div>
          <Dica conteudo="Fechar" rotulo lado="esquerda"><button type="button" className="botao-icone" aria-label="Fechar" onClick={aoFechar}><IconeX /></button></Dica>
        </div>

        <ol className="passos-importar">
          <li><span>1</span><div><strong>Baixe o modelo</strong><p>Colunas obrigatórias: nome, e-mail, matrícula e admissão. CPF, cargo, escala, entrada, perfil e gestor são opcionais.</p>
            <button type="button" className="botao pequeno" onClick={() => void api.modeloImportacao()}><IconeDownload />Modelo .csv</button></div></li>
          <li><span>2</span><div><strong>Escolha o arquivo</strong><p>{nomeArquivo || 'Nenhum arquivo escolhido.'}</p>
            <label className="botao pequeno escolher-arquivo"><IconeTabela />Escolher arquivo<input type="file" accept=".csv,text/csv,text/plain" onChange={(e) => void escolher(e)} /></label></div></li>
          <li><span>3</span><div><strong>Confira e importe</strong><p>Com algum erro, corrija na planilha e escolha de novo: ou entra todo mundo, ou ninguém.</p></div></li>
        </ol>

        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
        {previa && (
          <>
            {previa.gravado
              ? <Mensagem tipo="ok">{previa.validas} pessoa(s) cadastrada(s). Próximo passo: autorizar os computadores e gerar o código de primeiro acesso de cada uma.</Mensagem>
              : <Mensagem tipo={previa.comErro ? 'aviso' : 'info'}>{previa.validas} pronta(s) para importar{previa.comErro ? `, ${previa.comErro} com erro` : ''}.</Mensagem>}
            <div className="tabela-rolagem previa-importacao">
              <table className="tabela">
                <thead><tr><th>Linha</th><th>Matrícula</th><th>Nome</th><th>Situação</th></tr></thead>
                <tbody>
                  {previa.linhas.map((l) => (
                    <tr key={l.numero} className={l.situacao === 'ERRO' ? 'linha-erro' : undefined}>
                      <td className="num">{l.numero}</td>
                      <td className="num">{l.matricula || '—'}</td>
                      <td>{l.nome || '—'}</td>
                      <td>{l.situacao === 'OK'
                        ? <span className="selo sucesso"><IconeCheck />{previa.gravado ? 'Cadastrada' : 'Pronta'}</span>
                        : <span className="erro-linha"><span className="selo perigo"><IconeX />Erro</span>{l.mensagens.join('; ')}</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="gaveta-rodape">
          <button type="button" className="botao fantasma" onClick={aoFechar}>{previa?.gravado ? 'Fechar' : 'Cancelar'}</button>
          {!previa?.gravado && (
            <button type="button" className="botao primario" disabled={!previa || previa.comErro > 0 || previa.validas === 0 || ocupado}
              onClick={() => void enviar(csv, true)}>{ocupado ? 'Importando…' : `Importar ${previa?.validas ?? 0} pessoa(s)`}</button>
          )}
        </div>
      </section>
    </div>
  );
}
