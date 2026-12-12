-- Fase 7 (primeira parte), decisões do dono do projeto em 09/12/2026:
-- calendário da empresa, férias/atestados/abonos, fechamento do mês com "de acordo" do colaborador,
-- comprovante de cada marcação (NSR por empresa, Portaria MTP 671/2021), primeiro acesso com código do RH
-- e perfil de gestor de equipe.

-- ---- Gestor de equipe (ADR 0016) ----
alter table usuario drop constraint usuario_perfil_check;
alter table usuario add constraint usuario_perfil_check check (perfil in ('RH', 'GESTOR', 'COLABORADOR'));

-- Equipe = colaboradores cujo gestor_id aponta para o colaborador do gestor.
alter table colaborador add column gestor_id uuid references colaborador (id);
alter table colaborador add constraint colaborador_gestor_outro check (gestor_id is null or gestor_id <> id);
create index colaborador_gestor_idx on colaborador (gestor_id);

-- ---- Calendário: feriados nacionais são calculados no código (FeriadosNacionais); aqui os da empresa ----
create table feriado (
    id           uuid primary key default gen_random_uuid(),
    empresa_id   uuid         not null references empresa (id),
    data         date         not null,
    nome         varchar(120) not null,
    abrangencia  varchar(12)  not null check (abrangencia in ('ESTADUAL', 'MUNICIPAL', 'EMPRESA')),
    criado_em    timestamptz  not null default now(),
    unique (empresa_id, data)
);

-- ---- Férias, atestados, abonos e licenças ----
-- Atestado é dado de saúde (LGPD art. 11): guardamos só o período e um motivo curto, nunca CID nem o arquivo.
create table ausencia (
    id              uuid primary key default gen_random_uuid(),
    empresa_id      uuid         not null references empresa (id),
    colaborador_id  uuid         not null references colaborador (id),
    tipo            varchar(10)  not null check (tipo in ('FERIAS', 'ATESTADO', 'ABONO', 'LICENCA')),
    inicio          date         not null,
    fim             date         not null,
    -- Abono de algumas horas num único dia (ex.: consulta). Nulo = dias inteiros.
    minutos         integer      check (minutos between 1 and 720),
    motivo          varchar(500) not null,
    status          varchar(10)  not null default 'PENDENTE'
                    check (status in ('PENDENTE', 'APROVADA', 'RECUSADA', 'CANCELADA')),
    solicitado_por  uuid         not null references usuario (id),
    solicitado_em   timestamptz  not null default now(),
    decidido_por    uuid references usuario (id),
    decidido_em     timestamptz,
    motivo_decisao  varchar(500),
    check (fim >= inicio),
    check (fim - inicio <= 366),
    check (minutos is null or (tipo = 'ABONO' and inicio = fim))
);
create index ausencia_empresa_status_idx on ausencia (empresa_id, status);
create index ausencia_colab_inicio_idx on ausencia (colaborador_id, inicio);

-- ---- Fechamento do mês (banco de horas) ----
-- Foto dos totais no momento do fechamento. Reabrir não apaga: marca REABERTO e um novo fechamento é criado.
create table fechamento (
    id                  uuid primary key default gen_random_uuid(),
    empresa_id          uuid        not null references empresa (id),
    colaborador_id      uuid        not null references colaborador (id),
    competencia         date        not null check (extract(day from competencia) = 1),
    trabalhado_min      integer     not null,
    previsto_min        integer     not null,
    extras_min          integer     not null,
    extras_100_min      integer     not null,
    saldo_periodo_min   integer     not null,
    saldo_anterior_min  integer     not null,
    saldo_final_min     integer     not null,
    faltas              integer     not null,
    atrasos             integer     not null,
    fechado_por         uuid        not null references usuario (id),
    fechado_em          timestamptz not null default now(),
    situacao            varchar(12) not null default 'AGUARDANDO'
                        check (situacao in ('AGUARDANDO', 'DE_ACORDO', 'CONTESTADO', 'REABERTO')),
    respondido_em       timestamptz,
    contestacao         varchar(500),
    reaberto_por        uuid references usuario (id),
    reaberto_em         timestamptz,
    motivo_reabertura   varchar(500),
    check (situacao <> 'CONTESTADO' or contestacao is not null)
);
create unique index fechamento_vigente_uk on fechamento (colaborador_id, competencia) where situacao <> 'REABERTO';
create index fechamento_empresa_competencia_idx on fechamento (empresa_id, competencia);

-- ---- Comprovante de marcação: NSR (número sequencial de registro) por empresa ----
create table contador_nsr (
    empresa_id  uuid   primary key references empresa (id),
    ultimo      bigint not null
);

create table comprovante_registro (
    registro_id  uuid        primary key references registro_ponto (id),
    empresa_id   uuid        not null references empresa (id),
    nsr          bigint      not null,
    emitido_em   timestamptz not null default now(),
    unique (empresa_id, nsr)
);

-- Marcações já existentes ganham NSR na ordem em que chegaram ao servidor.
insert into comprovante_registro (registro_id, empresa_id, nsr, emitido_em)
select id, empresa_id, row_number() over (partition by empresa_id order by recebido_em, id), recebido_em
from registro_ponto;

insert into contador_nsr (empresa_id, ultimo)
select empresa_id, max(nsr) from comprovante_registro group by empresa_id;

create trigger comprovante_registro_somente_insercao
    before update or delete on comprovante_registro
    for each row execute function impedir_alteracao();

-- ---- Primeiro acesso: código de uso único que o RH entrega; o colaborador cria o próprio PIN ----
create table codigo_acesso (
    id              uuid primary key default gen_random_uuid(),
    empresa_id      uuid         not null references empresa (id),
    colaborador_id  uuid         not null references colaborador (id),
    codigo_hash     varchar(255) not null,
    criado_por      uuid         not null references usuario (id),
    criado_em       timestamptz  not null default now(),
    expira_em       timestamptz  not null,
    usado_em        timestamptz
);
create index codigo_acesso_colab_idx on codigo_acesso (colaborador_id);
