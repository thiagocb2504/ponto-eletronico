import { useEffect } from 'react';
import { reiniciarDemo } from './servidor';
import { removerAutorizacao } from '../nucleo/navegador';
import { sair } from '../nucleo/sessao';

/** Só na DEMONSTRAÇÃO: lembra que os dados são fictícios e permite recomeçar do zero. */
export function FaixaDemo() {
  useEffect(() => {
    document.documentElement.classList.add('modo-demo');
  }, []);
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
      <span><strong>Demonstração</strong> · empresa e pessoas fictícias, sem servidor</span>
      <button type="button" className="botao pequeno fantasma" onClick={recomecar}>Recomeçar</button>
    </div>
  );
}
