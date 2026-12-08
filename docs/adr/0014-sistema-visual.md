# 0014 — Sistema visual da interface web

- **Status**: Aceita
- **Data**: 2026-12-07

## Contexto
As primeiras versões ficaram genéricas: tudo verde ou tudo neutro, tabelas cruas e nada que ajudasse a entender o
dia ou o mês de relance.

## Decisão
- **Identidade**: superfícies calmas (papel no claro, grafite-floresta no escuro) e um único cartão de destaque
  ("herói") verde-floresta por tela, com detalhes em lima (#8FCF6A). Tipografia Plus Jakarta Sans, servida
  localmente (sem CDN, compatível com a CSP).
- **Colaborador**: a tela de ponto é um painel do dia: relógio, botão grande com a próxima marcação (as outras a um
  clique, nada é bloqueado), linha do tempo do dia, anel das horas e previsão de saída. "Meu ponto" mostra o mês:
  indicadores, calendário colorido pelo saldo, médias e o dia a dia com uma barra visual por dia.
- **RH**: "Agora" é um quadro da equipe em cartões, com contadores que funcionam como filtro; ajustes são cartões
  de aprovar/recusar; a página do colaborador abre com um cartão de perfil.
- **Dados** seguem a skill de visualização: cores validadas por script para daltonismo (trabalho verde, intervalo
  violeta, saldo negativo magenta, porque verde × vermelho reprovou), legenda sempre presente, texto nunca na cor
  do dado, rótulos que colidiriam são omitidos (o valor segue na dica e na lista).
- **Responsivo**: menu lateral no computador; barra superior e barra inferior de navegação no celular; tabelas
  viram cartões abaixo de 760 px.
