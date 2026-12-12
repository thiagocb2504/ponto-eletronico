# 0016 — Perfil de gestor de equipe

- **Status**: Aceita
- **Data**: 2026-12-09 (decisão do dono do projeto, que pediu o perfil)

## Contexto
Só havia dois perfis: `RH` (empresa toda) e `COLABORADOR` (só o próprio registro). Toda aprovação passava pelo RH,
que não acompanha o dia a dia de cada time.

## Decisão
- Terceiro perfil, `GESTOR`. Equipe de um gestor = colaboradores com `colaborador.gestor_id` apontando para o
  colaborador do gestor (um nível; quem não tem gestor é aprovado só pelo RH).
- O gestor vê, **só da própria equipe**: quadro "Agora", espelho, lembretes de pendências, ajustes e ausências, e
  aprova ou recusa ajustes e férias/atestados. Também bate o próprio ponto como qualquer colaborador.
- O gestor **não** cadastra pessoas, credenciais ou computadores, não fecha o mês, não exporta a folha e não vê a
  auditoria: isso continua só com o RH.
- Endpoints compartilhados em `/api/equipe/**` (RH e GESTOR); o `EquipeService` limita o gestor à equipe e
  responde 404 para quem está fora (não revela se a pessoa existe). `/api/rh/**` segue exclusivo do RH.
- Ninguém aprova o próprio pedido; ninguém muda o próprio perfil; um gestor com equipe não perde o perfil antes de
  a equipe ganhar outro gestor; a cadeia de gestores não pode ter ciclo.

## Consequências
- Testes de acesso cruzado entre equipes e entre empresas em `Fase7Test.gestorVeEAprovaSoAPropriaEquipe`.
- A troca de perfil vale no próximo login (o perfil vai no JWT).
