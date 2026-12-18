# 0022 — Atividade agregada no navegador (fase 5)

- **Status**: Aceita. Política de uso e parecer jurídico pendentes (critério de saída da fase 5).
- **Data**: 2026-12-17

## Contexto
RF04, RF05, RF10 e RF15 pedem um indicador ativo/ocioso com alerta acima de 25 min. Sem agente instalado (ADR 0011),
a única fonte no navegador é a **Idle Detection API** (Chrome e Edge no computador): diz só se a pessoa está usando o
computador (`userState`) e se a tela está bloqueada (`screenState`). Não diz nada sobre o que está na tela.

## Decisão
- **O que é medido**: só trechos de tempo `ATIVO` ou `OCIOSO`, com a jornada aberta (entre a entrada e a saída, fora do
  almoço), no navegador autorizado. Nunca tela, teclas, abas, sites ou conteúdo. A câmera não participa.
- **Como**: `web/src/nucleo/atividade.ts`. A pessoa dá a permissão uma vez (um clique na tela de ponto). O limite do
  Chrome é 60 s; o trecho ocioso começa no último uso (agora − 60 s). Os trechos ficam no `localStorage` e vão em lote
  a cada 5 min (`POST /api/ponto/atividade`, idempotente pelo id). Sem suporte ou sem permissão, nada é medido e o
  ponto funciona igual.
- **Cálculo** (`backend/.../jornada/Atividade.java`, código puro com testes): trechos ociosos com até 2 min de buraco
  viram uma ociosidade; acima de 25 min é **alerta**. Sobreposição não conta duas vezes. Média ociosa = minutos ociosos
  ÷ dias com medição.
- **Alerta não é punição**: o colaborador justifica (reunião, chamada, pausa, outro com texto) em "Meu ponto" (RF05).
  Não entra em avaliação nem no cálculo da jornada.
- **Transparência**: o mesmo componente (`ResumoDaAtividade`) mostra os mesmos números ao colaborador, ao gestor (só a
  equipe) e ao RH. O "meus dados" da LGPD inclui os trechos e as justificativas.
- Permissions-Policy do Caddy libera `idle-detection=(self)`.

## Consequências
- Firefox, Safari e celular não medem (aparece "sem medição"). Aceito: o indicador é auxiliar.
- Retenção dos trechos: pendente com o jurídico (`docs/lgpd/retencao.md`).
