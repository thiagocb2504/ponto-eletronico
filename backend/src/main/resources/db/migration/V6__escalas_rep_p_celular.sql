-- Fase 8: escalas por colaborador (ADR 0018), CPF cifrado e arquivos da Portaria MTP 671/2021 (ADR 0019),
-- ponto pelo celular com área permitida (ADR 0020).

-- ---- Escalas (ADR 0018) ----
alter table colaborador add column escala varchar(40) not null default 'PADRAO_8H_5X2'
    check (escala in ('PADRAO_8H_5X2', 'SEIS_POR_UM', 'DOZE_POR_TRINTA_E_SEIS', 'MEIO_PERIODO_6H',
                      'MEIO_PERIODO_4H', 'NOTURNO_5X2'));
alter table colaborador add column inicio_ciclo date;

-- Histórico: a escala vale a partir de uma data; os meses anteriores continuam calculados com a escala antiga.
create table escala_colaborador (
    id                uuid primary key default gen_random_uuid(),
    empresa_id        uuid        not null references empresa (id),
    colaborador_id    uuid        not null references colaborador (id),
    escala            varchar(40) not null,
    entrada_prevista  time,
    inicio_ciclo      date,
    vigente_desde     date        not null,
    definido_por      uuid references usuario (id),
    definido_em       timestamptz not null default now(),
    unique (colaborador_id, vigente_desde)
);
create index escala_colaborador_idx on escala_colaborador (empresa_id, colaborador_id, vigente_desde);

-- ---- CPF cifrado (ADR 0019): o hash continua para o login; a cópia cifrada só vai ao comprovante, AFD e AEJ ----
alter table colaborador add column cpf_cifrado bytea;

-- ---- Empregador no REP-P ----
alter table empresa add column local_prestacao varchar(100);
alter table empresa add column cno_caepf varchar(14) check (cno_caepf is null or cno_caepf ~ '^[0-9]{12,14}$');

-- ---- Marcação no REP-P (registro tipo 7 do AFD): hash SHA-256 encadeado, somente inserção ----
create table marcacao_rep (
    registro_id  uuid        primary key references registro_ponto (id),
    empresa_id   uuid        not null references empresa (id),
    nsr          bigint      not null,
    coletor      smallint    not null check (coletor between 1 and 5),
    offline      boolean     not null,
    gravado_em   timestamptz not null,
    hash         char(64)    not null,
    unique (empresa_id, nsr)
);
create trigger marcacao_rep_somente_insercao
    before update or delete on marcacao_rep
    for each row execute function impedir_alteracao();

-- ---- Demais eventos do REP-P que consomem NSR: 2 (empresa), 5 (empregado), 6 (evento sensível) ----
create table evento_rep (
    id               uuid primary key default gen_random_uuid(),
    empresa_id       uuid         not null references empresa (id),
    nsr              bigint       not null,
    tipo             smallint     not null check (tipo in (2, 5, 6)),
    gravado_em       timestamptz  not null default now(),
    responsavel_id   uuid references usuario (id),
    -- tipo 2: retrato do empregador no momento do evento
    razao_social     varchar(150),
    cnpj             varchar(14),
    cno_caepf        varchar(14),
    local_prestacao  varchar(100),
    -- tipo 5: I (inclusão), A (alteração), E (exclusão)
    operacao         char(1) check (operacao in ('I', 'A', 'E')),
    colaborador_id   uuid references colaborador (id),
    nome_empregado   varchar(52),
    -- tipo 6: 07 disponibilidade, 08 indisponibilidade do serviço
    codigo_evento    char(2),
    unique (empresa_id, nsr)
);
create trigger evento_rep_somente_insercao
    before update or delete on evento_rep
    for each row execute function impedir_alteracao();

-- ---- Ponto pelo celular (ADR 0020): liberado pelo RH, pessoa a pessoa, com área permitida ----
alter table colaborador add column ponto_celular boolean not null default false;
alter table colaborador add column area_latitude numeric(9, 6) check (area_latitude between -90 and 90);
alter table colaborador add column area_longitude numeric(9, 6) check (area_longitude between -180 and 180);
alter table colaborador add column area_raio_m integer check (area_raio_m between 50 and 5000);
alter table colaborador add column area_nome varchar(100);
alter table colaborador add constraint colaborador_celular_area
    check (not ponto_celular or (area_latitude is not null and area_longitude is not null and area_raio_m is not null));

alter table registro_ponto drop constraint registro_ponto_origem_check;
alter table registro_ponto add constraint registro_ponto_origem_check check (origem in ('AGENTE', 'CELULAR', 'RH'));
alter table registro_ponto drop constraint registro_ponto_check;
alter table registro_ponto add constraint registro_ponto_check
    check ((origem in ('AGENTE', 'CELULAR') and ajuste_id is null) or (origem = 'RH' and ajuste_id is not null));

-- Só a distância até a área e a precisão: as coordenadas da pessoa não são guardadas (LGPD, minimização).
create table localizacao_marcacao (
    registro_id  uuid    primary key references registro_ponto (id),
    empresa_id   uuid    not null references empresa (id),
    distancia_m  integer not null,
    precisao_m   integer not null,
    dentro       boolean not null
);
create trigger localizacao_marcacao_somente_insercao
    before update or delete on localizacao_marcacao
    for each row execute function impedir_alteracao();
