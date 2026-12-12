import type React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Mensagem, useTitulo } from '../componentes/comuns';
import { IconeBandeira, IconeCheck, IconeComputador, IconeDireita, IconeDocumento, IconeLocal, IconePessoas, IconeEstrela } from '../componentes/icones';
import { api } from '../nucleo/api';
import { mensagemDeErro } from '../nucleo/formato';
import { EtapaImplantacao } from '../nucleo/tipos';

const ETAPA: Record<EtapaImplantacao['chave'], { para: string; acao: string; icone: () => React.ReactNode; dica: string }> = {
  empresa: { para: '/fiscalizacao', acao: 'Preencher', icone: IconeLocal, dica: 'Local de prestação de serviços e CNO/CAEPF, que vão no AFD e no comprovante.' },
  feriados: { para: '/calendario', acao: 'Abrir calendário', icone: IconeBandeira, dica: 'Os nacionais já vêm prontos; adicione os da cidade e do estado com um clique.' },
  colaboradores: { para: '/colaboradores', acao: 'Importar ou cadastrar', icone: IconePessoas, dica: 'Use "Importar planilha" para trazer todo mundo de uma vez, com CPF e escala.' },
  equipes: { para: '/colaboradores', acao: 'Definir gestores', icone: IconeEstrela, dica: 'Dê o perfil de gestor e escolha quem aprova os pedidos de cada pessoa.' },
  computadores: { para: '/colaboradores', acao: 'Autorizar', icone: IconeComputador, dica: 'Na página de cada pessoa, aba Computadores, ou libere o ponto pelo celular.' },
  fiscalizacao: { para: '/fiscalizacao', acao: 'Conferir', icone: IconeDocumento, dica: 'Registro no INPI e certificado ICP-Brasil, para os arquivos saírem assinados.' },
};

/** Hook usado também pelo aviso no quadro "Agora": quantas etapas faltam. */
export function usePrimeirosPassos() {
  return useQuery({ queryKey: ['primeiros-passos'], queryFn: api.primeirosPassos, staleTime: 60_000 });
}

/** Assistente de implantação: as seis etapas para a empresa começar a usar, com o que já foi feito. */
export function PrimeirosPassos() {
  useTitulo('Primeiros passos');
  const etapas = usePrimeirosPassos();
  const lista = etapas.data ?? [];
  const feitas = lista.filter((e) => e.feita).length;
  const proxima = lista.find((e) => !e.feita);

  return (
    <div className="pagina">
      <section className="heroi passos-heroi" aria-labelledby="titulo-passos">
        <span className="heroi-rotulo">Implantação</span>
        <h1 id="titulo-passos">{!etapas.data ? 'Carregando…' : feitas === lista.length ? 'Empresa pronta para usar' : `Faltam ${lista.length - feitas} de ${lista.length} passos`}</h1>
        <p>Siga na ordem: cada passo usa o anterior. Dá para voltar aqui quando quiser, pelo menu.</p>
        {lista.length > 0 && (
          <div className="passos-medidor" role="meter" aria-valuemin={0} aria-valuemax={lista.length} aria-valuenow={feitas} aria-label="Passos concluídos">
            {lista.map((e) => <span key={e.chave} className={e.feita ? 'feito' : ''} />)}
          </div>
        )}
        {proxima && (
          <Link to={ETAPA[proxima.chave].para} className="botao acao">{ETAPA[proxima.chave].acao}: {proxima.titulo.toLowerCase()}<IconeDireita /></Link>
        )}
      </section>
      {etapas.error && <Mensagem tipo="erro">{mensagemDeErro(etapas.error)}</Mensagem>}

      <ol className="lista-etapas">
        {lista.map((e, i) => {
          const info = ETAPA[e.chave];
          const I = info.icone;
          return (
            <li key={e.chave} className={`cartao etapa${e.feita ? ' feita' : ''}${e === proxima ? ' atual' : ''}`}>
              <span className="etapa-numero" aria-hidden="true">{e.feita ? <IconeCheck /> : i + 1}</span>
              <div className="etapa-texto">
                <strong className="linha"><I />{e.titulo}</strong>
                <span>{e.detalhe}</span>
                <small>{info.dica}</small>
              </div>
              <Link to={info.para} className={`botao pequeno${e === proxima ? ' primario' : ''}`}>{e.feita ? 'Ver' : info.acao}</Link>
              <span className="sr-only">{e.feita ? 'concluído' : 'pendente'}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
