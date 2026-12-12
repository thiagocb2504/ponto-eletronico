# Ponto Eletrônico — regras do projeto

Sistema de ponto eletrônico multiempresa com login facial (ou PIN/CPF/RG), registro de jornada,
painel do RH, atividade agregada e alocação em projetos. Documento de origem:
[docs/requisitos/estruturacao-inicial.md](docs/requisitos/estruturacao-inicial.md).

Responda e documente em **português do Brasil**. Código (identificadores) em português quando for
termo de domínio (`RegistroPonto`, `jornada`, `empresaId`), inglês para termos técnicos genéricos.

## Monorepo

| Pasta        | Stack                                              | Comandos                          |
|--------------|----------------------------------------------------|-----------------------------------|
| `backend/`   | Java 21, Spring Boot 3, Spring Security, JPA, Flyway, PostgreSQL 16 | `./mvnw verify`  |
| `web/`       | React 19 + TypeScript (Vite): painel do RH **e** tela de bater ponto | `npm start`, `npm test`  |
| `infra/`     | Docker Compose, Caddy, scripts de backup           | `docker compose up -d`            |
| `docs/`      | Requisitos, ADRs (`docs/adr`), RIPD                | —                                 |

Cada pasta pode ter seu próprio `CLAUDE.md` com detalhes.

## Decisões que NÃO podem ser revertidas sem conversa com o dono do projeto

- Tudo roda no navegador; não há aplicativo instalado (ADR 0011). O ponto é batido num navegador que o RH
  autorizou num computador da empresa; em qualquer outro, o colaborador só consulta. Exceção (ADR 0020): quem o RH
  liberar marca pelo celular, com área permitida; fora dela a marcação vale e é sinalizada. Só a distância é guardada.
- Login facial, com alternativa por PIN do crachá, CPF ou RG.
- Almoço registrado pelo próprio colaborador. **Nunca** descontar intervalo automaticamente.
- Atividade = só indicador agregado ativo/ocioso, visível ao colaborador. Alerta de ociosidade > 25 min.
  **Nunca** capturar tela, conteúdo, teclas, abas ou URLs. Câmera só no momento do login.
- Perfis: `RH` (vê todos da própria empresa), `GESTOR` (vê e aprova só a própria equipe, ADR 0016, decisão de
  09/12/2026) e `COLABORADOR` (só o próprio registro).
- Escala por colaborador (ADR 0018, decisão de 12/12/2026): 8 h 5x2 é o padrão; também 6x1, 12x36, meio período
  (6 h e 4 h) e noturno. Troca vale a partir de uma data. Hora noturna reduzida (22 h–5 h) para todos.
- REP-P da Portaria MTP 671/2021 (ADR 0019): NSR, AFD "004" e AEJ "002" assinados (.p7s), comprovante em PDF (PAdES).
- Interface em React; backend em Java (ADR 0012).
- Piloto: 50 colaboradores, Windows 11 e Ubuntu 24.04.

## Regras de código

- **Multiempresa**: toda tabela de negócio tem `empresa_id`. Toda consulta filtra pela empresa do
  usuário autenticado (`UsuarioAutenticado.empresaId()`), nunca por parâmetro vindo do cliente.
- **Registro de ponto é imutável**: nada de `UPDATE`/`DELETE` em `registro_ponto`, `marcacao_rep`, `evento_rep`,
  `comprovante_registro` e `localizacao_marcacao` (triggers bloqueiam). Ajuste gera novo
  registro (origem `RH`) ligado a um `ajuste` aprovado. O sistema não bloqueia marcações fora de ordem:
  aceita e sinaliza inconsistência no cálculo da jornada.
- **Log de auditoria** é somente inserção (há trigger no banco que impede update/delete).
- Senhas, PIN, CPF e RG: hash **Argon2id** (`PasswordEncoder`). Nunca logar esses valores. Única exceção: o CPF
  também fica cifrado (AES-256-GCM, `CofreDados`, chave `PONTO_CHAVE_DADOS`) porque a Portaria 671 exige o CPF no
  comprovante, no AFD e no AEJ (ADR 0019). Nunca decifrar para outro fim.
- Template facial: cifrado em repouso (AES-256-GCM, chave `PONTO_CHAVE_BIOMETRIA`), nunca a imagem bruta. A imagem
  não sai do navegador; só o vetor de 128 números vai à API. Verificação 1:1, prova de vida e consentimento
  obrigatórios (ADR 0015). Só modelos com licença comercial clara (MediaPipe Apache-2.0, ResNet dlib CC0): nunca
  `shape_predictor_68` do dlib nem modelos de origem não declarada. Nunca logar nem devolver o vetor.
- Horários gravados como `timestamptz` (UTC); o dia de trabalho é calculado no `fuso_horario` da empresa.
- Migrações só por Flyway (`backend/src/main/resources/db/migration`). Nunca editar migração já aplicada:
  crie uma nova `V<n>__descricao.sql`.
- Regras de jornada ficam em `backend/.../jornada` como código puro (sem Spring) e **todo** cálculo novo
  vem com teste. Requisitos são referenciados como `RF01`…`RF17` em testes, issues e commits.
- Cada decisão de arquitetura relevante vira um ADR em `docs/adr/NNNN-titulo.md`.

## LGPD e conformidade

- Dado facial é dado pessoal sensível (LGPD art. 5º, II; art. 11). Coletar o mínimo.
- Ao desligar um colaborador (`data_desligamento`), o template facial deve ser eliminado.
- Retenção de cada tipo de dado: pendente de definição com jurídico (ver docs/requisitos).
- Painel do colaborador mostra os mesmos dados de atividade que o RH vê.
- Exportação AFD conforme Portaria MTP 671/2021 (fase 7).
