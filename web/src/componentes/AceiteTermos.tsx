import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { api } from '../nucleo/api';
import { mensagemDeErro } from '../nucleo/formato';
import { Mensagem } from './comuns';
import { IconeEscudoLgpd } from './icones';

/**
 * Aceite registrado da versão vigente dos termos de uso e da política de privacidade (LGPD art. 8º, §2º; ADR 0021).
 * Aparece uma vez por versão. Enquanto não aceita, a pessoa ainda pode ler a política (link) e sair.
 */
export function AceiteTermos() {
  const consultas = useQueryClient();
  const termos = useQuery({ queryKey: ['termos'], queryFn: api.termos, staleTime: 3_600_000 });
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const { pathname } = useLocation();
  // Na página da política, a pessoa lê sem o aviso por cima (lá mesmo há o botão de aceitar).
  if (!termos.data || termos.data.aceito || pathname === '/privacidade') return null;

  async function aceitar() {
    setSalvando(true);
    setErro('');
    try {
      const r = await api.aceitarTermos(termos.data!.versao);
      consultas.setQueryData(['termos'], r);
    } catch (e) {
      setErro(mensagemDeErro(e));
      setSalvando(false);
    }
  }

  return (
    <div className="sobreposicao centralizada" role="presentation">
      <section className="cartao aceite-termos" role="dialog" aria-modal="true" aria-labelledby="titulo-termos">
        <div className="cartao-corpo empilhar">
          <span className="aceite-icone" aria-hidden="true"><IconeEscudoLgpd /></span>
          <h2 id="titulo-termos">Antes de continuar</h2>
          <p>Este sistema registra o seu ponto para a empresa cumprir a lei trabalhista. Em resumo:</p>
          <ul className="aceite-lista">
            <li>Guardamos marcações, ausências, ajustes e o CPF (cifrado) porque a Portaria 671 exige.</li>
            <li>Nada de tela, teclas, sites ou conteúdo. A câmera só liga no login pelo rosto, se você escolher.</li>
            <li>No celular liberado pelo RH, a localização é lida só na hora da marcação; guardamos só a distância.</li>
            <li>Você baixa os seus dados e faz pedidos ao RH em <strong>Privacidade</strong>, com resposta em até 15 dias.</li>
          </ul>
          <p className="nota">Versão {termos.data.versao}. <Link to="/privacidade">Ler a política completa</Link>.</p>
          {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
          <button type="button" className="botao primario" disabled={salvando} onClick={() => void aceitar()}>
            {salvando ? 'Registrando…' : 'Li e concordo'}
          </button>
        </div>
      </section>
    </div>
  );
}
