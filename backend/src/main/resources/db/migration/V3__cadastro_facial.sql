-- Reconhecimento facial (fase 4, ADR 0015).
-- O template facial (vetores de 128 números de várias amostras, nunca a foto) fica em credencial.template_cifrado,
-- cifrado com AES-256-GCM e amarrado ao colaborador (o id entra como dado autenticado da cifra).
alter table credencial add column consentimento_em timestamptz;
alter table credencial add column amostras smallint;
alter table credencial add constraint credencial_facial_consentimento
    check (tipo <> 'FACIAL' or (consentimento_em is not null and amostras between 3 and 10));
