# 0023 — Projetos e alocação (fase 6)

- **Status**: Aceita.
- **Data**: 2026-12-17

## Decisão
- **Cadastro**: o RH cria projetos ou **importa** do GitHub (repositórios de uma organização ou usuário) e do Jira Cloud
  (projetos de um site `*.atlassian.net`). O token serve só para a chamada: não é gravado nem logado. Endereços fixos
  (GitHub) ou restritos a `*.atlassian.net` (Jira), sem seguir redirecionamento, para o servidor não virar ponte para a
  rede interna (SSRF). Projeto importado não se repete (`origem` + `id_externo`).
- **Alocação (RF03)**: o colaborador escolhe o projeto na tela de bater ponto e troca quando quiser. Vale até trocar
  (no máximo uma alocação aberta por pessoa). Nunca bloqueia marcação.
- **Horas por projeto (RF11)**: interseção da alocação com o tempo **trabalhado pelas marcações**
  (`jornada/Alocacoes.java`, testado): almoço e tempo fora da jornada não contam; trecho sem saída por mais de 16 h
  (saída esquecida) não vira tempo, como no cálculo da jornada.
- RH vê a empresa; gestor, a própria equipe; o colaborador vê as próprias horas em "Meu ponto".

## Fora do escopo
- Tarefas dentro do projeto e sincronização contínua com o Jira/GitHub (só importação da lista).
