# Ponto Eletrônico

Ponto eletrônico multiempresa com login facial (ou PIN do crachá, CPF ou RG), registro de jornada,
painel do RH, atividade agregada e alocação em projetos. Piloto: 50 colaboradores, Windows 11 e Ubuntu 24.04.

- Requisitos e decisões do dono do projeto: [docs/requisitos/estruturacao-inicial.md](docs/requisitos/estruturacao-inicial.md)
- Decisões de arquitetura: [docs/adr](docs/adr/README.md)
- Regras para quem mexe no código (inclusive o Claude Code): [CLAUDE.md](CLAUDE.md)

## Estado atual

| Fase | Situação |
|------|----------|
| 1. Fundação (backend, banco, autenticação, perfis) | **Feita** |
| 2. Ponto no navegador (PIN, entrada/saída/almoço, offline) | **Pronto** (o agente desktop foi trocado pelo navegador, ADR 0011); falta rodar nas 5 máquinas piloto |
| 3. Painel do RH | **Telas prontas** (React): status, colaboradores, espelho, ajustes, auditoria e "Meu ponto"; falta o RH fechar um período de teste |
| 4. Reconhecimento facial | **Pronto no código** (ADR 0015): cadastro com termo LGPD, login 1:1 com prova de vida, template cifrado; falta RIPD aprovado e medir no piloto |
| 5. Atividade agregada | Não começada (o modelo de dados já tem a tabela) |
| 6. Projetos | Não começada (o modelo de dados já tem as tabelas) |
| 7. Fechamento | **Pronta** (ADR 0016 e 0017): feriados, férias/atestados/abonos, fechamento com "de acordo", banco de horas, comprovante com NSR, PIN criado pelo colaborador, gestor de equipe, lembretes e CSV para a folha |
| 8. Pronto para vender | **Pronta no código** (ADR 0018 a 0021): escalas (6x1, 12x36, meio período, noturno com hora reduzida), REP-P da Portaria 671 (CPF cifrado, AFD "004" e AEJ "002" com .p7s, comprovante em PDF PAdES, tela Fiscalização), ponto pelo celular com área permitida, LGPD (canal do titular, meus dados, aceite dos termos, minutas), produção (limitador no banco, métricas e alertas, backup cifrado e teste de restauração) e implantação (importação por planilha, primeiros passos). Falta: INPI, certificado ICP-Brasil, revisão jurídica, teste de invasão e piloto |

## Rodar localmente

Backend (precisa de JDK 21 e de um PostgreSQL 16 em `localhost:5432`, banco/usuário/senha `ponto`):

```bash
cd backend
PONTO_JWT_SEGREDO="$(openssl rand -base64 48)" \
PONTO_CHAVE_BIOMETRIA="$(openssl rand -base64 32)" \
PONTO_CHAVE_DADOS="$(openssl rand -base64 32)" \
PONTO_BOOTSTRAP_EMPRESA_NOME="Empresa Piloto" \
PONTO_BOOTSTRAP_EMPRESA_CNPJ="11222333000181" \
PONTO_BOOTSTRAP_RH_EMAIL="rh@empresa.com.br" \
PONTO_BOOTSTRAP_RH_SENHA="troque-esta-senha" \
./mvnw spring-boot:run
```

Testes (não precisam de Docker nem de Postgres instalado: usam um PostgreSQL embarcado):

```bash
cd backend && ./mvnw verify
cd web && npm ci && npm test
```

Interface web (abre em http://localhost:4200, com proxy para o backend):

```bash
cd web && npm ci && npm start
```

Para bater ponto num computador: no painel, abra o colaborador, aba **Computadores**, registre o computador e
abra o link de ativação no Chrome daquela máquina. A partir daí, o login ali mostra a tela **Bater ponto**.

## Implantação do piloto

Veja [infra/README.md](infra/README.md) e o roteiro de produção em [docs/operacao/producao.md](docs/operacao/producao.md).
Documentos da Portaria 671 em [docs/rep-p](docs/rep-p) e minutas da LGPD em [docs/lgpd](docs/lgpd).

## API (resumo)

| Método e rota | Quem | Requisito |
|---------------|------|-----------|
| `POST /api/auth/login` | todos (com `serial`/`tokenDispositivo` no navegador autorizado) | RF01 |
| `POST /api/auth/dispositivo` | navegador autorizado: PIN, CPF ou RG | RF01 |
| `POST /api/ponto/registros` | navegador autorizado (lote, idempotente) | RF02, RF16 |
| `GET /api/ponto/registros`, `GET /api/ponto/jornada` | colaborador | RF04 |
| `POST /api/ponto/ajustes/inclusao` e `/desconsideracao` | colaborador | RF06 |
| `POST /api/dispositivo/heartbeat` | navegador autorizado, a cada 60 s | RF07 |
| `GET/POST /api/rh/colaboradores`, `PUT .../credenciais`, `POST .../desligamento` | RH | RF08 |
| `GET/POST /api/rh/dispositivos` | RH | RF08 |
| `GET /api/rh/status` | RH | RF07 |
| `GET /api/rh/colaboradores/{id}/registros` e `/jornada` | RH | RF09 |
| `GET /api/rh/ajustes`, `POST /api/rh/ajustes/{id}/decisao` | RH | RF12 |
| `GET /api/rh/auditoria` | RH | RF13 |

Erros seguem o formato ProblemDetail (RFC 9457).
