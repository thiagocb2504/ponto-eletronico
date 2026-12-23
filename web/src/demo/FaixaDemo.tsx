import { reiniciarDemo } from './servidor';
import { removerAutorizacao } from '../nucleo/navegador';
import { sair } from '../nucleo/sessao';

/** Só na DEMONSTRAÇÃO: linha no topo, com lugar próprio (nunca por cima das telas), e o botão de recomeçar do zero. */
export function FaixaDemo() {
  function recomecar() {
    reiniciarDemo();
    removerAutorizacao();
    localStorage.removeItem('ponto.fila');
    localStorage.removeItem('ponto.atividade');
    sair();
    window.location.assign(import.meta.env.BASE_URL);
  }
  return (
    <div className="faixa-demo" role="note">
      <span><strong>Demonstração</strong> com dados fictícios<span className="faixa-detalhe">, sem servidor</span></span>
      <button type="button" onClick={recomecar}>Recomeçar</button>
    </div>
  );
}
