# Registro de decisões de arquitetura (ADRs)

Cada decisão relevante vira um arquivo `NNNN-titulo.md` com contexto, decisão e consequências.
Decisão superada não é apagada: ganha status "Substituída por NNNN".

| ADR | Título | Status |
|-----|--------|--------|
| [0001](0001-monorepo-e-adrs.md) | Monorepo e registro de decisões | Aceita |
| [0002](0002-isolamento-multiempresa.md) | Isolamento multiempresa por `empresa_id` | Aceita |
| [0003](0003-autenticacao-jwt-argon2id.md) | Autenticação com JWT e Argon2id | Aceita |
| [0004](0004-login-do-agente-e-dispositivo.md) | Login do agente: token de dispositivo + credencial | Substituída por 0011 |
| [0005](0005-registro-imutavel-e-idempotente.md) | Registro de ponto imutável, idempotente e sem bloqueio | Aceita |
| [0006](0006-fila-offline-e-login-offline.md) | Fila offline e login offline no agente | Substituída por 0011 |
| [0007](0007-regras-de-jornada.md) | Regras de jornada e parâmetros da CLT | Proposta (validar com jurídico/contador) |
| [0008](0008-testes-com-postgres-embarcado.md) | Testes de integração com PostgreSQL embarcado | Aceita |
| [0009](0009-versoes-da-stack.md) | Versões da stack | Aceita |
| [0010](0010-painel-do-rh.md) | Painel do RH em Angular | Substituída por 0012 |
| [0011](0011-tudo-no-navegador.md) | Tudo no navegador: sem agente desktop | Aceita |
| [0012](0012-web-em-react.md) | Interface web em React | Aceita |
| [0013](0013-jornada-padrao-8h-5x2.md) | Jornada padrão: 8 h por dia, escala 5x2 | Aceita |
| [0014](0014-sistema-visual.md) | Sistema visual da interface web | Aceita |
| [0015](0015-reconhecimento-facial.md) | Reconhecimento facial no navegador | Aceita (pendente jurídico e RIPD) |
| [0016](0016-perfil-gestor-de-equipe.md) | Perfil de gestor de equipe | Aceita |
| [0017](0017-calendario-ausencias-fechamento.md) | Calendário, ausências, fechamento, comprovante e primeiro acesso | Aceita (comprovante pendente jurídico) |
| [0018](0018-escalas-por-colaborador.md) | Escalas por colaborador e hora noturna | Aceita (substitui parte da 0013) |
| [0019](0019-rep-p-portaria-671.md) | REP-P: CPF cifrado, AFD, AEJ e comprovante assinado | Aceita (pendente INPI, certificado e jurídico) |
| [0020](0020-ponto-pelo-celular.md) | Ponto pelo celular com área permitida | Aceita (exceção à 0011) |
| [0021](0021-lgpd-canal-do-titular.md) | LGPD: canal do titular, aceite dos termos e minutas | Aceita (minutas pendentes de jurídico) |
| [0022](0022-atividade-agregada.md) | Atividade agregada no navegador (Idle Detection) | Aceita (pendente política e jurídico) |
| [0023](0023-projetos-e-alocacao.md) | Projetos, alocação e importação do Jira/GitHub | Aceita |
| [0024](0024-demonstracao-github-pages.md) | Demonstração no GitHub Pages, sem servidor | Aceita |
| [0025](0025-encerramento-de-acesso-no-desligamento.md) | Desligamento encerra as sessões abertas | Aceita |
