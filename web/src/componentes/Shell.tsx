import { useQuery } from '@tanstack/react-query';
import { ReactNode, useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { api } from '../nucleo/api';
import { iniciarFila } from '../nucleo/fila-ponto';
import { acompanhaEquipe, ehRh, podeBaterPonto, sair, useSessao } from '../nucleo/sessao';
import { origemDe, transicaoDeSessao } from '../nucleo/transicao-sessao';
import { AlternarTema, Avatar, Marca, SeletorTema } from './comuns';
import {
  IconeAjustes, IconeAtividade, IconeBandeira, IconeCadeado, IconeCalendario, IconeChave, IconeEscudo, IconeMala, IconePessoas,
  IconeCheck, IconeDocumento, IconeMaleta, IconeMenu, IconePulso, IconeEscudoLgpd, IconeExpandir, IconeRecolher, IconeRelogio, IconeSair,
} from './icones';
import { AceiteTermos } from './AceiteTermos';
import { Dica } from './Dica';

interface Item { para: string; rotulo: string; curto?: string; icone: ReactNode; contador?: number }

const classe = ({ isActive }: { isActive: boolean }) => (isActive ? 'ativo' : undefined);

const CHAVE_MENU = 'ponto.menu';

export function Shell() {
  const s = useSessao();
  const baterPonto = podeBaterPonto(s);
  const rh = ehRh(s);
  const equipeVisivel = acompanhaEquipe(s);
  /** Menu lateral recolhido (só ícones): lembrado neste navegador. Atalho: Ctrl+B (⌘B no Mac). */
  const [recolhido, setRecolhido] = useState(() => localStorage.getItem(CHAVE_MENU) === 'recolhido');
  useEffect(() => {
    localStorage.setItem(CHAVE_MENU, recolhido ? 'recolhido' : 'aberto');
  }, [recolhido]);
  useEffect(() => {
    const atalho = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && !(e.target as HTMLElement)?.closest?.('input, textarea')) {
        e.preventDefault();
        setRecolhido((r) => !r);
      }
    };
    window.addEventListener('keydown', atalho);
    return () => window.removeEventListener('keydown', atalho);
  }, []);
  const navegar = useNavigate();
  /** Sai com animação: o app se fecha num círculo até o botão clicado e o login aparece por trás. */
  const sairAnimado = (botao: HTMLElement) =>
    void transicaoDeSessao('sair', origemDe(botao), async () => {
      // Vai primeiro para o login (público) e só então encerra a sessão: a tela antiga não "pisca" vazia.
      await navegar('/login', { replace: true, flushSync: true });
      sair();
    });
  const pendentes = useQuery({ queryKey: ['ajustes', 'PENDENTE'], queryFn: () => api.ajustes('PENDENTE'), enabled: equipeVisivel, refetchInterval: 60_000 });
  const ausPendentes = useQuery({ queryKey: ['ausencias-equipe', 'PENDENTE'], queryFn: () => api.ausenciasEquipe('PENDENTE'), enabled: equipeVisivel, refetchInterval: 60_000 });
  const solicitacoes = (pendentes.data?.length ?? 0) + (ausPendentes.data?.length ?? 0);

  // Num navegador autorizado, a fila de marcações continua sendo enviada em qualquer tela.
  useEffect(() => {
    if (baterPonto) iniciarFila();
  }, [baterPonto]);

  const meuDia: Item[] = [
    ...(baterPonto ? [{ para: '/ponto', rotulo: 'Bater ponto', curto: 'Ponto', icone: <IconeRelogio /> }] : []),
    ...(s?.colaboradorId ? [{ para: '/meu-ponto', rotulo: 'Meu ponto', curto: 'Meu mês', icone: <IconeCalendario /> }] : []),
    ...(s?.colaboradorId ? [{ para: '/minhas-ausencias', rotulo: 'Férias e ausências', curto: 'Ausências', icone: <IconeMala /> }] : []),
    ...(s?.colaboradorId ? [{ para: '/meu-acesso', rotulo: 'Meu acesso', curto: 'Acesso', icone: <IconeChave /> }] : []),
  ];
  const equipe: Item[] = equipeVisivel ? [
    { para: '/status', rotulo: 'Agora', icone: <IconeAtividade /> },
    { para: '/colaboradores', rotulo: rh ? 'Colaboradores' : 'Minha equipe', curto: 'Equipe', icone: <IconePessoas /> },
    { para: '/ajustes', rotulo: 'Solicitações', curto: 'Pedidos', icone: <IconeAjustes />, contador: solicitacoes || undefined },
    { para: '/atividade', rotulo: 'Atividade', icone: <IconePulso /> },
    { para: '/projetos', rotulo: 'Projetos', icone: <IconeMaleta /> },
    { para: '/calendario', rotulo: 'Calendário', icone: <IconeBandeira /> },
    ...(rh ? [
      { para: '/fechamento', rotulo: 'Fechamento', icone: <IconeCadeado /> },
      { para: '/fiscalizacao', rotulo: 'Fiscalização', curto: 'Portaria', icone: <IconeDocumento /> },
      { para: '/primeiros-passos', rotulo: 'Primeiros passos', curto: 'Implantar', icone: <IconeCheck /> },
      { para: '/auditoria', rotulo: 'Auditoria', icone: <IconeEscudo /> },
    ] : []),
  ] : [];

  /** Celular: a barra inferior mostra 4 telas e "Mais" abre o resto (antes, o que passava de 5 ficava inacessível). */
  const todos = [...meuDia, ...equipe];
  const [mais, setMais] = useState(false);

  const link = (i: Item) => {
    const nav = (
      <NavLink key={i.para} to={i.para} className={classe}>
        {i.icone}<span className="nav-rotulo">{i.rotulo}</span>
        {i.contador && <span className="contador" aria-label={`${i.contador} pendentes`}>{i.contador}</span>}
      </NavLink>
    );
    const pedidos = i.contador ? `${i.contador} ${i.contador === 1 ? 'pedido aguardando' : 'pedidos aguardando'} sua decisão` : undefined;
    if (recolhido) return <Dica key={i.para} conteudo={i.rotulo} detalhe={pedidos} lado="direita">{nav}</Dica>;
    return pedidos ? <Dica key={i.para} conteudo={pedidos} lado="direita">{nav}</Dica> : nav;
  };

  return (
    <div className={`app${recolhido ? ' menu-recolhido' : ''}`}>
      <aside className="lateral" aria-label="Menu">
        <div className="lateral-topo">
          <Marca />
          <Dica conteudo={recolhido ? 'Expandir o menu' : 'Recolher o menu'} detalhe="Atalho: Ctrl+B" lado="direita">
            <button type="button" className="botao-icone alternar-menu" aria-expanded={!recolhido} aria-keyshortcuts="Control+B"
              aria-label={recolhido ? 'Expandir o menu' : 'Recolher o menu'} onClick={() => setRecolhido(!recolhido)}>
              {recolhido ? <IconeExpandir /> : <IconeRecolher />}
            </button>
          </Dica>
        </div>
        {meuDia.length > 0 && <><div className="nav-grupo">Meu dia</div><nav className="nav" aria-label="Meu dia">{meuDia.map(link)}</nav></>}
        {equipe.length > 0 && <><div className="nav-grupo">Equipe</div><nav className="nav" aria-label="Equipe">{equipe.map(link)}</nav></>}
        <div className="lateral-rodape">
          <nav className="nav" aria-label="Conta">{link({ para: '/privacidade', rotulo: 'Privacidade', icone: <IconeEscudoLgpd /> })}</nav>
          <div className="cartao-usuario">
            <Avatar nome={s?.nome} />
            <div className="identidade"><strong>{s?.nome}</strong><span>{rh ? 'RH' : s?.perfil === 'GESTOR' ? 'Gestor de equipe' : 'Colaborador'}</span></div>
            <Dica conteudo="Sair" rotulo lado="direita">
              <button type="button" className="botao-icone" aria-label="Sair" onClick={(e) => sairAnimado(e.currentTarget)}><IconeSair /></button>
            </Dica>
          </div>
          {recolhido ? <AlternarTema /> : <SeletorTema />}
        </div>
      </aside>

      <header className="barra-topo">
        <Marca subtitulo={false} lado={30} />
        <div className="linha">
          <Dica conteudo="Privacidade" rotulo lado="baixo">
            <NavLink to="/privacidade" className="botao-icone" aria-label="Privacidade"><IconeEscudoLgpd /></NavLink>
          </Dica>
          <AlternarTema />
          <Dica conteudo="Sair" rotulo lado="baixo">
            <button type="button" className="botao-icone" aria-label="Sair" onClick={(e) => sairAnimado(e.currentTarget)}><IconeSair /></button>
          </Dica>
          <Avatar nome={s?.nome} tamanho="p" />
        </div>
      </header>

      <main className="principal">
        <Outlet />
      </main>
      <AceiteTermos />

      <nav className="barra-inferior" aria-label="Navegação">
        {[...meuDia, ...equipe].slice(0, todos.length > 5 ? 4 : 5).map((i) => (
          <NavLink key={i.para} to={i.para} className={classe} onClick={() => setMais(false)}>
            {i.icone}<span>{i.curto ?? i.rotulo}</span>
            {i.contador && <span className="contador">{i.contador}</span>}
          </NavLink>
        ))}
        {todos.length > 5 && (
          <button type="button" className={`mais-celular${mais ? ' ativo' : ''}`} aria-expanded={mais} aria-controls="menu-mais" onClick={() => setMais(!mais)}>
            <IconeMenu /><span>Mais</span>
          </button>
        )}
      </nav>
      {mais && (
        <div className="sobreposicao menu-mais-fundo" role="presentation" onClick={() => setMais(false)}>
          <nav id="menu-mais" className="menu-mais" aria-label="Mais telas" onClick={(e) => e.stopPropagation()}>
            {todos.slice(4).map((i) => (
              <NavLink key={i.para} to={i.para} className={classe} onClick={() => setMais(false)}>
                {i.icone}<span>{i.rotulo}</span>{i.contador && <span className="contador">{i.contador}</span>}
              </NavLink>
            ))}
            <NavLink to="/privacidade" className={classe} onClick={() => setMais(false)}><IconeEscudoLgpd /><span>Privacidade</span></NavLink>
          </nav>
        </div>
      )}
    </div>
  );
}
