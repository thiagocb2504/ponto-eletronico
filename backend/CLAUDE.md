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
- RH e gestor: endpoints de acompanhamento em `/api/equipe/**`; sempre passe pelo `EquipeService.exigir(eu, id)`
  (gestor só enxerga a própria equipe, ADR 0016). Teste de acesso cruzado entre equipes e entre empresas.
- Tabelas novas da fase 7 usam repositórios com `JdbcClient` (`dominio/*Repository` com records), não entidades.
- Feriados e ausências entram no cálculo pelo `CalendarioService.doColaborador` (`jornada/Calendario`); mês fechado
  trava ajustes e ausências via `FechamentoService.exigirAberto`.
- Escalas (ADR 0018): `jornada/Escala` + histórico `escala_colaborador`. Período sempre com
  `EscalaService.contratos(colaborador)` (contrato por dia), nunca `colaborador.contrato()` sozinho. Na escala noturna,
  o dia de uma marcação é `Contrato.diaDaMarcacao` (madrugada = dia anterior); busque marcações até o dia seguinte.
- REP-P (ADR 0019, pacote `rep/`): `GravadorRegistroPonto` chama `RegistradorRep.marcar` na mesma transação (NSR,
  comprovante, tipo 7 com hash encadeado). Ajuste do RH não consome NSR. `Afd`, `Aej`, `Leiaute`, `ComprovantePdf`
  são código puro e testados em `AfdAejTest`; leiautes em `docs/rep-p/leiaute-afd-aej.md`. CPF só via `CofreDados`.
- Celular (ADR 0020): `PontoService.registrar` aceita sessão sem dispositivo só se `colaborador.pontoCelular`;
  grava em `localizacao_marcacao` só distância/precisão/dentro. Nunca bloqueia por estar fora da área.
- Atividade (fase 5, ADR 0022): `jornada/Atividade` (puro, testado) + `AtividadeService`. Só trechos ATIVO/OCIOSO;
  o colaborador, o gestor e o RH veem o mesmo resumo. Trecho só do navegador autorizado (`exigirDispositivo`).
- Projetos (fase 6, ADR 0023): `jornada/Alocacoes` (horas = alocação ∩ tempo trabalhado; saída esquecida não conta),
  `ProjetoRepository`, `ProjetoService`, `ProjetosExternos` (GitHub/Jira; token nunca guardado; Jira só *.atlassian.net).
- Login facial recusa o mesmo vetor duas vezes em 24 h (`descritor_usado`, HMAC com a chave biométrica).
- `SegurancaTest` varre todas as rotas com `{id}`: rota nova com id entra no teste sozinha; se ela vazar dado de
  outra empresa, o build quebra.
