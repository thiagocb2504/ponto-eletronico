# backend — regras específicas

- Build e testes: `./mvnw verify` (JDK 21). Testes de integração sobem um PostgreSQL embarcado; não precisam de Docker.
- Pacotes:
  - `jornada/` — regras de jornada, código puro sem Spring. Todo cálculo novo vem com teste em `CalculadoraJornadaTest`.
  - `dominio/` — entidades JPA e repositórios. Toda busca de dado de cliente filtra por `empresaId`.
  - `servico/` — casos de uso, com `@Transactional`.
  - `api/` — controllers e DTOs (`Visoes`). Nunca serialize entidade direto.
  - `seguranca/`, `config/`, `auditoria/`.
- Controllers recebem `UsuarioAutenticado eu`; use `eu.empresaId()` e `eu.exigirColaborador()`.
- Escrita em `registro_ponto` só pelo `GravadorRegistroPonto`. Nada de update/delete (o banco também bloqueia).
- Migração nova: `src/main/resources/db/migration/V<n>__descricao.sql`. Não edite migração já aplicada.
- Endpoint novo do RH: inclua um teste de acesso cruzado entre empresas.
- Erros de negócio: lance `ErroApi` (vira ProblemDetail).
