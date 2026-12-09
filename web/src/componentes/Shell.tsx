import { useQuery } from '@tanstack/react-query';
import { ReactNode, useEffect } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { api } from '../nucleo/api';
import { iniciarFila } from '../nucleo/fila-ponto';
import { ehRh, podeBaterPonto, sair, useSessao } from '../nucleo/sessao';
import { origemDe, transicaoDeSessao } from '../nucleo/transicao-sessao';
import { AlternarTema, Avatar, Marca, SeletorTema } from './comuns';
import { IconeRosto, IconeAjustes, IconeAtividade, IconeCalendario, IconeEscudo, IconePessoas, IconeRelogio, IconeSair } from './icones';
import { Dica } from './Dica';

interface Item { para: string; rotulo: string; curto?: string; icone: ReactNode; contador?: number }

const classe = ({ isActive }: { isActive: boolean }) => (isActive ? 'ativo' : undefined);

export function Shell() {
  const s = useSessao();
  const baterPonto = podeBaterPonto(s);
  const rh = ehRh(s);
  const navegar = useNavigate();
  /** Sai com animação: o app se fecha num círculo até o botão clicado e o login aparece por trás. */
  const sairAnimado = (botao: HTMLElement) =>
    void transicaoDeSessao('sair', origemDe(botao), async () => {
      // Vai primeiro para o login (público) e só então encerra a sessão: a tela antiga não "pisca" vazia.
      await navegar('/login', { replace: true, flushSync: true });
      sair();
    });
  const pendentes = useQuery({ queryKey: ['ajustes', 'PENDENTE'], queryFn: () => api.ajustes('PENDENTE'), enabled: rh, refetchInterval: 60_000 });

  // Num navegador autorizado, a fila de marcações continua sendo enviada em qualquer tela.
  useEffect(() => {
    if (baterPonto) iniciarFila();
  }, [baterPonto]);

  const meuDia: Item[] = [
    ...(baterPonto ? [{ para: '/ponto', rotulo: 'Bater ponto', curto: 'Ponto', icone: <IconeRelogio /> }] : []),
    ...(s?.colaboradorId ? [{ para: '/meu-ponto', rotulo: 'Meu ponto', curto: 'Meu mês', icone: <IconeCalendario /> }] : []),
    ...(s?.colaboradorId ? [{ para: '/meu-rosto', rotulo: 'Meu rosto', curto: 'Rosto', icone: <IconeRosto /> }] : []),
  ];
  const equipe: Item[] = rh ? [
    { para: '/status', rotulo: 'Agora', icone: <IconeAtividade /> },
    { para: '/colaboradores', rotulo: 'Colaboradores', curto: 'Equipe', icone: <IconePessoas /> },
    { para: '/ajustes', rotulo: 'Ajustes', icone: <IconeAjustes />, contador: pendentes.data?.length || undefined },
    { para: '/auditoria', rotulo: 'Auditoria', icone: <IconeEscudo /> },
  ] : [];

  const link = (i: Item) => {
    const nav = (
      <NavLink key={i.para} to={i.para} className={classe}>
        {i.icone}<span>{i.rotulo}</span>
        {i.contador && <span className="contador" aria-label={`${i.contador} pendentes`}>{i.contador}</span>}
      </NavLink>
    );
    return i.contador
      ? <Dica key={i.para} conteudo={`${i.contador} ${i.contador === 1 ? 'pedido aguardando' : 'pedidos aguardando'} sua decisão`} lado="direita">{nav}</Dica>
      : nav;
  };

  return (
    <div className="app">
      <aside className="lateral">
        <Marca />
        {meuDia.length > 0 && <><div className="nav-grupo">Meu dia</div><nav className="nav" aria-label="Meu dia">{meuDia.map(link)}</nav></>}
        {equipe.length > 0 && <><div className="nav-grupo">Equipe</div><nav className="nav" aria-label="Equipe">{equipe.map(link)}</nav></>}
        <div className="lateral-rodape">
          <div className="cartao-usuario">
            <Avatar nome={s?.nome} />
            <div className="identidade"><strong>{s?.nome}</strong><span>{rh ? 'RH' : 'Colaborador'}</span></div>
            <Dica conteudo="Sair" rotulo lado="direita">
              <button type="button" className="botao-icone" aria-label="Sair" onClick={(e) => sairAnimado(e.currentTarget)}><IconeSair /></button>
            </Dica>
          </div>
          <SeletorTema />
        </div>
      </aside>

      <header className="barra-topo">
        <Marca subtitulo={false} lado={30} />
        <div className="linha">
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

      <nav className="barra-inferior" aria-label="Navegação">
        {[...meuDia, ...equipe].slice(0, 5).map((i) => (
          <NavLink key={i.para} to={i.para} className={classe}>
            {i.icone}<span>{i.curto ?? i.rotulo}</span>
            {i.contador && <span className="contador">{i.contador}</span>}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
