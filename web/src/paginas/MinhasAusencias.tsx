import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CartaoAusencia, FormAusencia } from '../componentes/Ausencias';
import { Mensagem, Vazio, useTitulo } from '../componentes/comuns';
import { IconeMais, IconeMala } from '../componentes/icones';
import { api } from '../nucleo/api';
import { ROTULO_AUSENCIA, diasEntre, hoje, mensagemDeErro, periodo } from '../nucleo/formato';
import { useFuso } from '../nucleo/sessao';
import { Ausencia } from '../nucleo/tipos';

/**
 * Férias, atestados, abonos e licenças do próprio colaborador: pede, acompanha e cancela enquanto pendente.
 * Aprovada, a ausência some da jornada prevista (sem falta) no espelho.
 */
export function MinhasAusencias() {
  useTitulo('Férias e ausências');
  const fuso = useFuso();
  const consultas = useQueryClient();
  const [pedindo, setPedindo] = useState(false);
  const [erro, setErro] = useState('');
  const lista = useQuery({ queryKey: ['minhas-ausencias'], queryFn: api.minhasAusencias });
  const hojeData = hoje(fuso);
  const ano = hojeData.slice(0, 4);

  const todas = lista.data ?? [];
  const abertas = todas.filter((a) => (a.status === 'PENDENTE' || a.status === 'APROVADA') && a.fim >= hojeData)
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  const historico = todas.filter((a) => !abertas.includes(a));
  const proxima = abertas.find((a) => a.status === 'APROVADA');
  const feriasNoAno = todas.filter((a) => a.tipo === 'FERIAS' && a.status === 'APROVADA' && a.inicio.startsWith(ano))
    .reduce((s, a) => s + diasEntre(a.inicio, a.fim), 0);
  const aguardando = todas.filter((a) => a.status === 'PENDENTE').length;
  const faltam = proxima ? diasEntre(hojeData, proxima.inicio) - 1 : null;

  async function cancelar(a: Ausencia) {
    setErro('');
    try {
      await api.cancelarAusencia(a.id);
      await consultas.invalidateQueries({ queryKey: ['minhas-ausencias'] });
    } catch (e) {
      setErro(mensagemDeErro(e));
    }
  }

  return (
    <div className="pagina">
      <section className="heroi heroi-ausencias" aria-labelledby="titulo-ausencias">
        <div className="empilhar">
          <span className="heroi-rotulo">Férias e ausências</span>
          <h1 id="titulo-ausencias">
            {proxima
              ? faltam! > 0 ? <>Faltam <em>{faltam} {faltam === 1 ? 'dia' : 'dias'}</em> para {ROTULO_AUSENCIA[proxima.tipo].toLowerCase()}</>
                : <>Você está de {ROTULO_AUSENCIA[proxima.tipo].toLowerCase()} até {periodo(proxima.fim, proxima.fim).slice(0, 5)}</>
              : 'Planeje suas férias e registre atestados'}
          </h1>
          <p>Peça aqui; o RH ou sua liderança aprova. Dias aprovados não contam como falta.</p>
        </div>
        <div className="heroi-numeros">
          <div><strong>{feriasNoAno}</strong><span>dias de férias em {ano}</span></div>
          <div><strong>{aguardando}</strong><span>{aguardando === 1 ? 'pedido aguardando' : 'pedidos aguardando'}</span></div>
          <button type="button" className="botao acao-heroi" onClick={() => setPedindo(true)}><IconeMais />Novo pedido</button>
        </div>
      </section>

      {(erro || lista.error) && <Mensagem tipo="erro">{erro || mensagemDeErro(lista.error)}</Mensagem>}

      <section className="cartao" aria-labelledby="titulo-proximas">
        <div className="cartao-cabecalho"><div><h2 id="titulo-proximas">Próximas e aguardando</h2><p>Enquanto estiver aguardando, você pode cancelar.</p></div></div>
        <div className="cartao-corpo grade-ausencias">
          {abertas.map((a) => (
            <CartaoAusencia key={a.id} a={a} fuso={fuso}
              acoes={a.status === 'PENDENTE' && <button type="button" className="botao fantasma pequeno" onClick={() => void cancelar(a)}>Cancelar pedido</button>} />
          ))}
          {!lista.isLoading && abertas.length === 0 && <Vazio icone={<IconeMala />}>Nada marcado por enquanto.</Vazio>}
          {lista.isLoading && <div className="esqueleto esqueleto-cartoes" />}
        </div>
      </section>

      {historico.length > 0 && (
        <section className="cartao" aria-labelledby="titulo-historico">
          <div className="cartao-cabecalho"><div><h2 id="titulo-historico">Histórico</h2><p>Ausências passadas, recusadas e canceladas.</p></div></div>
          <div className="cartao-corpo grade-ausencias">
            {historico.map((a) => <CartaoAusencia key={a.id} a={a} fuso={fuso} />)}
          </div>
        </section>
      )}

      {pedindo && (
        <FormAusencia titulo="Novo pedido" aoFechar={() => setPedindo(false)} aoEnviar={async (p) => {
          await api.pedirAusencia(p);
          setPedindo(false);
          await consultas.invalidateQueries({ queryKey: ['minhas-ausencias'] });
        }} />
      )}
    </div>
  );
}
