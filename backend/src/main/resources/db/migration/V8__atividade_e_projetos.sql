-- Fase 5 (atividade agregada, RF04, RF05, RF10, RF15) e fase 6 (projetos, RF03, RF11).
-- As tabelas evento_atividade, projeto e alocacao_projeto já existem desde a V1; aqui entram só o que faltava.

-- Atividade: o navegador manda trechos ATIVO/OCIOSO em lote, com id gerado no cliente (reenvio sem duplicar).
-- Continua sem nenhum conteúdo: nem tela, nem tecla, nem aba, nem URL.
alter table evento_atividade add column id_cliente uuid;
create unique index evento_atividade_cliente_uk on evento_atividade (empresa_id, id_cliente) where id_cliente is not null;
alter table evento_atividade add column justificativa_texto varchar(200);
alter table evento_atividade add column justificado_em timestamptz;

-- Projetos importados do Jira ou do GitHub não se repetem; nome continua único na empresa.
alter table projeto add column descricao varchar(500);
create unique index projeto_externo_uk on projeto (empresa_id, origem, id_externo) where id_externo is not null;

-- No máximo uma alocação aberta por colaborador (trocar de projeto fecha a anterior).
create unique index alocacao_aberta_uk on alocacao_projeto (colaborador_id) where fim is null;
create index alocacao_empresa_inicio_idx on alocacao_projeto (empresa_id, inicio);

-- Login facial: impressão (HMAC-SHA256 com a chave biométrica, irreversível) de cada vetor aceito, por 24 h.
-- O mesmo vetor enviado de novo é reenvio (replay): uma câmera de verdade nunca gera dois vetores idênticos.
-- Não guarda o vetor nem nada que o reconstrua; some em 24 h e junto com o cadastro facial.
create table descritor_usado (
    colaborador_id  uuid        not null references colaborador (id),
    impressao       bytea       not null,
    usado_em        timestamptz not null default now(),
    primary key (colaborador_id, impressao)
);
create index descritor_usado_em_idx on descritor_usado (usado_em);
