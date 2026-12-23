# web — regras específicas

- `npm start` (proxy para o backend em :8080), `npm test` (Vitest + Testing Library), `npm run build` (tsc + Vite).
- `src/nucleo/`: `api.ts` (todas as chamadas), `sessao.ts` (JWT em sessionStorage), `navegador.ts` (autorização
  do navegador em localStorage), `fila-ponto.ts`, `tema.ts`, `formato.ts` (horas, datas, jornada, rótulos),
  `tipos.ts` (espelho dos DTOs do backend). Estado compartilhado em `Loja` + `useSyncExternalStore`.
- Dados da API com TanStack Query (`useQuery`); depois de alterar, `invalidateQueries` da chave afetada.
- Horários e dias sempre no fuso da empresa (`useFuso()`), nunca no do navegador. Use `formato.ts`.
- Jornada por escala (ADR 0018): carga do dia vem de `api.meuAcesso().cargaDiariaMinutos` (tela de ponto) ou do
  previsto do espelho; rótulos em `componentes/escalas.tsx`. Não use `JORNADA` para previsto. Escala noturna: o dia
  de trabalho vira ao meio-dia e a linha do tempo passa de 24 h (`resumirDia(..., diaBase)`, `minutoDesde`).
- Sistema visual (ADR 0014): superfícies calmas (papel / grafite-floresta) + UM cartão `.heroi` verde-floresta por
  tela, com lima nos destaques. Fonte Plus Jakarta Sans (e Geist Mono para código), servidas localmente.
  Classes globais em `src/estilos.css`; `style={{}}` só para geometria de dado (largura de barra, posição na linha
  do tempo). Cores só por variável de papel (`--texto`, `--destaque`, `--botao`, `--acao`, `--heroi-*`...).
- Paleta de marca Pistachio #1B3B1A, #2E5D2C, #5B8F43, #8FCF6A, #C7E9A5, #F3FBE6 (`--pistache-1..6`).
  Cores de dado validadas com o script da skill dataviz (rode de novo se mudar): trabalho #5B8F43 / #71B34E,
  intervalo #8A7CF0 / #8F80F0, saldo negativo #B8478F / #D867A8 (claro / escuro). Texto nunca na cor do dado;
  cor nunca é a única pista (sempre texto, ícone ou legenda junto). Contraste de texto ≥ 4,5:1 nos dois temas.
- Troca de tema em "persianas" (`definirTema` em `nucleo/tema.ts` + bloco no fim de `estilos.css`): View Transitions
  API + máscara em faixas de 72 px animada por `@property --persiana`. Sem suporte ou com "reduzir movimento",
  troca instantânea. Implementação própria da técnica (sem dependências).
- Entrar e sair animados (`nucleo/transicao-sessao.ts` + bloco "Entrar e sair" em `estilos.css`): View Transitions com
  círculo a partir do botão. O `RouterProvider` **tem** de vir de `react-router/dom` (o de `react-router` ignora
  `flushSync` e a foto da tela nova sai errada). `view-transition-name` só num elemento visível por vez: nome repetido
  ou elemento nomeado que some no meio aborta a transição inteira.
- Dicas (tooltips): sempre `<Dica>` de `componentes/Dica.tsx`, nunca o atributo `title` nativo. Botão só com ícone usa
  `<Dica rotulo>` (o texto repete o aria-label). Para explicar indicador ou campo, `<DicaInfo>`. Dica complementa,
  não substitui: informação essencial continua visível na tela (no celular, toque não abre dica).
- Login (`LayoutAcesso`): cartão centralizado e alto (a webcam do notebook fica no meio, em cima), fundo verde.
  Tema "o tempo": hora certa no topo e mostrador atrás do cartão (`RelogioLogin.tsx`, no fuso da última sessão via
  `ultimoFuso()`), aurora e brilho de borda em CSS, pausados com a câmera ligada e desligados com "reduzir movimento".
- Login pelo rosto sem gesto: prova de vida passiva com piscada só se faltar sinal (ADR 0015). Não mexa nos limiares
  sem recalibrar com foto balançando na mão.
- Rosto (ADR 0015): `nucleo/facial.ts` (motor, carregado sob demanda), `nucleo/prova-de-vida.ts` (lógica pura,
  testada), `componentes/CameraFacial.tsx`. Modelos em `public/modelos` (fora do git) via `npm run modelos`.
  A câmera só liga em `CameraFacial` e sempre desliga ao sair. Nunca enviar nem guardar imagem.
- Equipe: telas de acompanhamento usam `/api/equipe/*` (RH vê a empresa; gestor, a própria equipe). `ExigeEquipe` nas
  rotas; o que é só do RH (cadastro, fechamento, auditoria) fica em `ExigeRh`.
- Lembretes do colaborador: lógica pura em `nucleo/lembretes.ts` (testada); nunca bloqueiam marcação.
- Feriado e ausência no calendário usam textura (listras) + texto, sem cor nova de dado.
- Nunca `<select>`, `<input type="date">` nem `<input type="time">` nativos: use `<Seletor>`, `<CampoData>` e `<CampoHora>`
  (`componentes/Seletor.tsx` e `CamposDataHora.tsx`), todos com o efeito "morph" de `componentes/Morph.tsx` (o campo
  vira o painel e encolhe de volta; CSS próprio, inspirado no Morph Select do beui.dev, sem Motion). Calendário com
  semana começando na segunda, feriados marcados, intervalo e teclado completo.
  Sistemas operacionais em `componentes/sistemas.tsx` (ícones genéricos, sem logotipo de marca).
- Busca de pessoas: `<BuscaPessoas>` (sugestões; com 1 letra só iniciais de nome/sobrenome; escolher abre a pessoa).
- Menu lateral recolhível (só ícones, com dica), lembrado em `localStorage` (`ponto.menu`); atalho Ctrl+B.
- "Dia a dia": todas as linhas no mesmo eixo de horas do mês (`EixoHoras`), medidor contra 8 h e saldo divergente.
- Gráficos em `componentes/graficos.tsx` (linha do tempo, anel, calendário), lógica em `nucleo/dia.ts` (testada).
- Responsivo: menu lateral > 900 px; abaixo, barra superior + barra inferior. Tabelas usam `.tabela.responsiva`
  com `data-rotulo` em cada célula para virar cartão no celular (2 colunas; `.tres-colunas` na tabela, `.duas-colunas`/`.largura-total` na célula). Confira sempre em 1440 px e 390 px.
- Logo: `docs/marca/logo-original.png` (lilás) e `logo-pistachio.png` (verde, gerada por `scripts/recolorir-logo.py`).
- Sem script inline no `index.html`: o Caddy aplica CSP `script-src 'self'`.
- Bater ponto: só em `/ponto`, com sessão de navegador autorizado ou celular liberado (`podeBaterPonto`,
  `marcaPeloCelular`). Toda marcação passa pela fila (`registrarPonto`) antes de ir à rede; sem rede, a fila marca
  `offline` (AFD). No celular, `lerLocalizacao()` só no clique, com o horário do clique; sem localização, marca igual.
  Nunca bloqueie uma marcação: só sugira.
- Portaria 671: tela `Fiscalizacao` (RH) e comprovante com CPF, INPI, hash e "Baixar PDF" (assinado no servidor).
- Não usar as skills/bibliotecas de 3D e animação instaladas no ambiente.
- Atividade (fase 5): o colaborador precisa ver exatamente os mesmos dados de atividade que o RH vê.
- Atividade (ADR 0022): `nucleo/atividade.ts` (Idle Detection; lógica pura `Segmentador` testada), `componentes/atividade.tsx`
  (`ResumoDaAtividade` é o MESMO para colaborador, gestor e RH), `componentes/NaJornada.tsx` (projeto e medição na tela de
  ponto). Ativo usa a cor de trabalho e ocioso a de intervalo (par já validado).
- Projetos (ADR 0023): `paginas/Projetos.tsx` (equipe; cadastro e importação só para o RH).
- Demonstração (ADR 0024): `src/demo/*` só entra na build `npm run build:demo` (`VITE_DEMO=true`). Toda rota nova da
  API precisa de uma rota equivalente em `demo/servidor.ts`, senão a demo do portfólio quebra. Caminhos de arquivos
  públicos sempre com `import.meta.env.BASE_URL` (o Pages serve em `/ponto-eletronico/`).
- Celular: a barra inferior mostra 4 telas e "Mais" (folha com o resto).
