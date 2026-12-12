-- LGPD (ADR 0021): canal do titular e aceite dos termos de uso e da política de privacidade.

-- Pedidos do titular (LGPD art. 18). Prazo de resposta: 15 dias (art. 19, II). Nada é apagado: a resposta fica.
create table solicitacao_titular (
    id              uuid primary key default gen_random_uuid(),
    empresa_id      uuid         not null references empresa (id),
    usuario_id      uuid         not null references usuario (id),
    tipo            varchar(20)  not null check (tipo in ('CONFIRMACAO', 'ACESSO', 'CORRECAO', 'ELIMINACAO',
                                                          'PORTABILIDADE', 'INFORMACAO', 'REVOGACAO')),
    descricao       varchar(1000) not null,
    situacao        varchar(12)  not null default 'ABERTA' check (situacao in ('ABERTA', 'ATENDIDA', 'RECUSADA')),
    criada_em       timestamptz  not null default now(),
    prazo           timestamptz  not null,
    resposta        varchar(2000),
    respondida_em   timestamptz,
    respondida_por  uuid references usuario (id),
    check ((situacao = 'ABERTA') = (respondida_em is null))
);
create index solicitacao_titular_empresa_idx on solicitacao_titular (empresa_id, situacao, criada_em);

-- Aceite de cada versão dos termos e da política (prova do art. 8º, §2º). Somente inserção.
create table aceite_termos (
    id          uuid primary key default gen_random_uuid(),
    empresa_id  uuid        not null references empresa (id),
    usuario_id  uuid        not null references usuario (id),
    versao      varchar(20) not null,
    aceito_em   timestamptz not null default now(),
    unique (usuario_id, versao)
);
create trigger aceite_termos_somente_insercao
    before update or delete on aceite_termos
    for each row execute function impedir_alteracao();

-- Limitador de tentativas fora da memória (várias instâncias atrás do balanceador).
create table tentativa_login (
    chave       varchar(320) primary key,
    inicio      timestamptz  not null,
    falhas      integer      not null
);
