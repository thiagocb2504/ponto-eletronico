-- Modelo inicial do Ponto Eletrônico.
-- Regras: toda tabela de negócio tem empresa_id (isolamento multiempresa);
-- registro_ponto e log_auditoria são somente inserção (triggers ao final).

create table empresa (
    id            uuid primary key default gen_random_uuid(),
    nome          varchar(200) not null,
    cnpj          varchar(14)  not null unique check (cnpj ~ '^[0-9]{14}$'),
    fuso_horario  varchar(64)  not null default 'America/Sao_Paulo',
    criado_em     timestamptz  not null default now()
);

create table usuario (
    id          uuid primary key default gen_random_uuid(),
    empresa_id  uuid         not null references empresa (id),
    nome        varchar(200) not null,
    email       varchar(254) not null,
    -- Argon2id. Nulo para quem só usa o agente (login por PIN/CPF/RG/rosto).
    senha_hash  varchar(255),
    perfil      varchar(20)  not null check (perfil in ('RH', 'COLABORADOR')),
    ativo       boolean      not null default true,
    criado_em   timestamptz  not null default now()
);
-- E-mail único no sistema todo: o login do painel não pede a empresa (ver ADR 0003).
create unique index usuario_email_uk on usuario (lower(email));
create index usuario_empresa_idx on usuario (empresa_id);

create table colaborador (
    id                    uuid primary key default gen_random_uuid(),
    empresa_id            uuid        not null references empresa (id),
    usuario_id            uuid        not null unique references usuario (id),
    matricula             varchar(30) not null,
    cargo                 varchar(120),
    data_admissao         date        not null,
    data_desligamento     date,
    -- Jornada contratual usada no cálculo de saldo (fase 7 trará escalas completas).
    carga_diaria_minutos  integer     not null default 480 check (carga_diaria_minutos between 0 and 720),
    -- Dias de trabalho no padrão ISO-8601 (1 = segunda ... 7 = domingo).
    dias_trabalho         varchar(20) not null default '1,2,3,4,5' check (dias_trabalho ~ '^[1-7](,[1-7])*$'),
    entrada_prevista      time,
    criado_em             timestamptz not null default now(),
    unique (empresa_id, matricula),
    check (data_desligamento is null or data_desligamento >= data_admissao)
);
create index colaborador_empresa_idx on colaborador (empresa_id);

create table dispositivo (
    id                uuid primary key default gen_random_uuid(),
    empresa_id        uuid         not null references empresa (id),
    colaborador_id    uuid         not null references colaborador (id),
    sistema           varchar(20)  not null check (sistema in ('WINDOWS', 'UBUNTU')),
    serial            varchar(100) not null unique,
    -- SHA-256 do token de dispositivo (valor aleatório de 256 bits entregue uma única vez ao RH).
    token_hash        varchar(64)  not null,
    ultimo_heartbeat  timestamptz,
    ativo             boolean      not null default true,
    criado_em         timestamptz  not null default now()
);
create index dispositivo_colaborador_idx on dispositivo (colaborador_id);

create table credencial (
    id                uuid primary key default gen_random_uuid(),
    empresa_id        uuid         not null references empresa (id),
    colaborador_id    uuid         not null references colaborador (id),
    tipo              varchar(10)  not null check (tipo in ('FACIAL', 'PIN', 'CPF', 'RG')),
    -- PIN/CPF/RG: hash Argon2id. Nunca o valor em claro.
    valor_hash        varchar(255),
    -- FACIAL: template (embedding) cifrado. Nunca a imagem.
    template_cifrado  bytea,
    ativo             boolean      not null default true,
    criado_em         timestamptz  not null default now(),
    check (
        (tipo = 'FACIAL' and template_cifrado is not null and valor_hash is null)
        or (tipo <> 'FACIAL' and valor_hash is not null and template_cifrado is null)
    )
);
create unique index credencial_ativa_uk on credencial (colaborador_id, tipo) where ativo;

create table ajuste (
    id              uuid primary key default gen_random_uuid(),
    empresa_id      uuid         not null references empresa (id),
    colaborador_id  uuid         not null references colaborador (id),
    -- INCLUSAO: cria uma marcação que faltou. DESCONSIDERACAO: anula uma marcação errada
    -- sem apagá-la (o registro original continua no banco).
    tipo            varchar(20)  not null check (tipo in ('INCLUSAO', 'DESCONSIDERACAO')),
    registro_id     uuid,
    novo_tipo       varchar(20)  check (novo_tipo in ('ENTRADA', 'ALMOCO_INICIO', 'ALMOCO_FIM', 'SAIDA')),
    novo_momento    timestamptz,
    justificativa   varchar(500) not null,
    status          varchar(10)  not null default 'PENDENTE' check (status in ('PENDENTE', 'APROVADO', 'RECUSADO')),
    solicitado_em   timestamptz  not null default now(),
    decidido_por    uuid references usuario (id),
    decidido_em     timestamptz,
    motivo_decisao  varchar(500),
    check (
        (tipo = 'INCLUSAO' and novo_tipo is not null and novo_momento is not null and registro_id is null)
        or (tipo = 'DESCONSIDERACAO' and registro_id is not null and novo_tipo is null and novo_momento is null)
    )
);
create index ajuste_empresa_status_idx on ajuste (empresa_id, status);

create table registro_ponto (
    -- Gerado pelo agente (UUID) para tornar o envio idempotente na sincronização offline.
    id              uuid primary key,
    empresa_id      uuid        not null references empresa (id),
    colaborador_id  uuid        not null references colaborador (id),
    tipo            varchar(20) not null check (tipo in ('ENTRADA', 'ALMOCO_INICIO', 'ALMOCO_FIM', 'SAIDA')),
    -- Momento da marcação (relógio do agente); recebido_em é o relógio do servidor.
    momento         timestamptz not null,
    recebido_em     timestamptz not null default now(),
    origem          varchar(10) not null check (origem in ('AGENTE', 'RH')),
    dispositivo_id  uuid references dispositivo (id),
    ajuste_id       uuid references ajuste (id),
    check ((origem = 'AGENTE' and ajuste_id is null) or (origem = 'RH' and ajuste_id is not null))
);
create index registro_ponto_colab_momento_idx on registro_ponto (colaborador_id, momento);
create index registro_ponto_empresa_momento_idx on registro_ponto (empresa_id, momento);

alter table ajuste add constraint ajuste_registro_fk foreign key (registro_id) references registro_ponto (id);

create table evento_atividade (
    id              bigserial primary key,
    empresa_id      uuid        not null references empresa (id),
    colaborador_id  uuid        not null references colaborador (id),
    inicio          timestamptz not null,
    fim             timestamptz not null,
    -- Somente o estado agregado. Nenhum conteúdo, janela, tecla ou URL.
    estado          varchar(10) not null check (estado in ('ATIVO', 'OCIOSO')),
    justificativa   varchar(30) check (justificativa in ('REUNIAO', 'CHAMADA', 'PAUSA', 'OUTRO')),
    check (fim > inicio)
);
create index evento_atividade_colab_inicio_idx on evento_atividade (colaborador_id, inicio);

create table projeto (
    id           uuid primary key default gen_random_uuid(),
    empresa_id   uuid         not null references empresa (id),
    nome         varchar(200) not null,
    origem       varchar(10)  not null default 'MANUAL' check (origem in ('MANUAL', 'JIRA', 'GITHUB')),
    id_externo   varchar(200),
    ativo        boolean      not null default true,
    criado_em    timestamptz  not null default now(),
    unique (empresa_id, nome)
);

create table alocacao_projeto (
    id              uuid primary key default gen_random_uuid(),
    empresa_id      uuid        not null references empresa (id),
    colaborador_id  uuid        not null references colaborador (id),
    projeto_id      uuid        not null references projeto (id),
    inicio          timestamptz not null,
    fim             timestamptz,
    check (fim is null or fim > inicio)
);
create index alocacao_colab_inicio_idx on alocacao_projeto (colaborador_id, inicio);

create table log_auditoria (
    id          bigserial primary key,
    empresa_id  uuid,
    usuario_id  uuid,
    acao        varchar(120) not null,
    alvo        varchar(500),
    status      integer,
    momento     timestamptz  not null default now(),
    ip          varchar(45)
);
create index log_auditoria_empresa_momento_idx on log_auditoria (empresa_id, momento desc);

-- Tabelas somente inserção: impede UPDATE e DELETE no banco, não só na aplicação.
create function impedir_alteracao() returns trigger
    language plpgsql as
$$
begin
    raise exception 'A tabela % é somente inserção (operação % negada)', tg_table_name, tg_op
        using errcode = 'insufficient_privilege';
end;
$$;

create trigger registro_ponto_somente_insercao
    before update or delete on registro_ponto
    for each row execute function impedir_alteracao();

create trigger log_auditoria_somente_insercao
    before update or delete on log_auditoria
    for each row execute function impedir_alteracao();
