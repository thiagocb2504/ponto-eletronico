import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '../nucleo/api';
import { medirDuranteJornada, permitirMedicao, useMedicao } from '../nucleo/atividade';
import { hora, horas, mensagemDeErro } from '../nucleo/formato';
import { Mensagem } from './comuns';
import { DicaInfo } from './Dica';
import { IconeAtividade } from './icones';
import { Seletor } from './Seletor';

/**
 * Na tela de bater ponto: em que projeto a pessoa está (RF03) e se a atividade está sendo medida (RF15).
 * Nada aqui bloqueia a marcação de ponto.
 */

const SEM_PROJETO = '__nenhum__';

/** RF03: escolher o projeto ao iniciar a jornada (e trocar quando quiser). */
export function ProjetoAtual({ trabalhando, dia, fuso }: { trabalhando: boolean; dia: string; fuso: string }) {
  const consultas = useQueryClient();
  const projetos = useQuery({ queryKey: ['projetos-ativos'], queryFn: api.projetosAtivos });
  const alocacao = useQuery({ queryKey: ['minha-alocacao', dia], queryFn: () => api.minhaAlocacao(dia, dia) });
  const [erro, setErro] = useState<string | null>(null);

  if (!projetos.data?.length) return null; // empresa sem projetos cadastrados: não mostra nada

  const atual = alocacao.data?.atual;
  const hojeNoAtual = alocacao.data?.periodo.find((p) => p.projetoId === atual?.id)?.minutos ?? 0;

  async function escolher(id: string) {
    setErro(null);
    try {
      await api.escolherProjeto(id === SEM_PROJETO ? null : id);
      await consultas.invalidateQueries({ queryKey: ['minha-alocacao'] });
    } catch (e) {
      setErro(mensagemDeErro(e));
    }
  }

  return (
    <div className="na-jornada">
      <Seletor rotulo="Projeto agora" valor={atual?.id ?? SEM_PROJETO} aoMudar={(id) => void escolher(id)} comBusca={projetos.data.length > 7}
        opcoes={[
          { valor: SEM_PROJETO, rotulo: 'Nenhum projeto', detalhe: 'Atividades gerais' },
          ...projetos.data.map((p) => ({ valor: p.id, rotulo: p.nome, detalhe: p.descricao ?? undefined })),
        ]} />
      <p className="nota linha">
        {atual ? `Desde ${hora(alocacao.data?.desde, fuso)} · ${horas(hojeNoAtual)} hoje neste projeto.` : trabalhando ? 'Escolha o projeto do dia para as horas irem para ele.' : 'As horas contam para o projeto enquanto você trabalha.'}
        <DicaInfo sobre="Projeto" conteudo="Em que você está trabalhando" detalhe="As horas contam para este projeto enquanto você estiver trabalhando (almoço não entra), até você trocar." />
      </p>
      {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
    </div>
  );
}

const TEXTO_SITUACAO = {
  'sem-suporte': 'Este navegador não mede atividade (só o Chrome e o Edge no computador). O ponto funciona normalmente.',
  'aguardando-permissao': 'Para medir ativo/ocioso, o navegador pede sua permissão uma vez.',
  negada: 'Você não permitiu a medição de atividade. O ponto funciona normalmente; para mudar, libere "Detecção de inatividade" nas permissões do site.',
  pausada: 'Medição pausada: só mede com a jornada aberta (não mede no almoço nem depois da saída).',
  medindo: '',
} as const;

/** RF15: liga a medição com a jornada aberta e mostra, sem esconder nada, o que está sendo medido. */
export function MedicaoAtividade({ trabalhando, fuso }: { trabalhando: boolean; fuso: string }) {
  const m = useMedicao();
  useEffect(() => {
    void medirDuranteJornada(trabalhando);
  }, [trabalhando, m.situacao]);

  return (
    <div className="na-jornada">
      <div className="linha entre">
        <span className="rotulo-pequeno linha"><IconeAtividade />Atividade
          <DicaInfo sobre="Atividade" conteudo="Só se você está usando o computador ou não" detalhe="Nunca lê tela, teclas, abas ou sites. O RH vê exatamente o que você vê em Meu ponto." />
        </span>
        {m.situacao === 'medindo' && m.estado && (
          <span className={`selo ${m.estado === 'ATIVO' ? 'marca' : 'violeta'}`}>
            <span className={`ponto-atv ${m.estado === 'ATIVO' ? 'ativo' : 'ocioso'}`} aria-hidden="true" />
            {m.estado === 'ATIVO' ? 'Ativo' : 'Ocioso'} desde {hora(m.desde ?? undefined, fuso)}
          </span>
        )}
      </div>
      {m.situacao !== 'medindo' && <p className="nota">{TEXTO_SITUACAO[m.situacao]}</p>}
      {m.situacao === 'aguardando-permissao' && trabalhando && (
        <button type="button" className="botao pequeno" onClick={() => void permitirMedicao()}>Permitir medição</button>
      )}
      {m.pendentes > 0 && <p className="nota">{m.pendentes} trecho(s) guardado(s) aguardando envio.</p>}
    </div>
  );
}

/** Meu ponto: horas em cada projeto no mês (RF11, visão do próprio colaborador). */
export function MeusProjetos({ de, ate }: { de: string; ate: string }) {
  const consulta = useQuery({ queryKey: ['minha-alocacao', de, ate], queryFn: () => api.minhaAlocacao(de, ate) });
  const periodo = consulta.data?.periodo ?? [];
  if (!consulta.data || (!periodo.length && !consulta.data.atual)) return null;
  const maior = Math.max(...periodo.map((p) => p.minutos), 60);
  return (
    <section className="cartao" aria-labelledby="titulo-meus-projetos">
      <div className="cartao-cabecalho">
        <div><h2 id="titulo-meus-projetos">Meus projetos neste mês</h2><p>{consulta.data.atual ? `Agora: ${consulta.data.atual.nome}. Troque na tela de bater ponto.` : 'Escolha o projeto na tela de bater ponto.'}</p></div>
      </div>
      <ul className="lista-projetos">
        {periodo.map((p) => (
          <li key={p.projetoId}>
            <div className="linha entre"><strong>{p.projeto}</strong><strong className="num">{horas(p.minutos)}</strong></div>
            <div className="barra-projeto" role="img" aria-label={`${p.projeto}: ${horas(p.minutos)}`}><span style={{ width: `${(p.minutos / maior) * 100}%` }} /></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
