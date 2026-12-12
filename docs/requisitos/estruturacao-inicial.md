# Ponto Eletrônico — Estruturação Inicial do Projeto

7 de dez. de 2026 · Thiago

> **Mudança posterior (07/12/2026, decisão do dono do projeto):** o agente desktop foi abandonado. Tudo roda no
> navegador (Chrome), e o ponto só pode ser batido num navegador que o RH autorizou no computador da empresa.
> Os requisitos do "Agente desktop" (RF14–RF17) foram reinterpretados em [ADR 0011](../adr/0011-tudo-no-navegador.md).
>
> **Também em 07/12/2026:** a interface passou de Angular para React ([ADR 0012](../adr/0012-web-em-react.md)) e a
> jornada ficou igual para todos: 8 h por dia, escala 5x2, 40 h semanais, 200 h mensais ([ADR 0013](../adr/0013-jornada-padrao-8h-5x2.md)).

## Visão geral

Sistema de ponto eletrônico com reconhecimento facial, começando como projeto pessoal e pensado para
atender várias empresas. O piloto tem 50 colaboradores, com equipamentos fornecidos pela empresa, em
Windows e Ubuntu.

- **Objetivo**: registrar entrada, saída e almoço com login facial ou alternativo, e dar ao RH visão de
  horários, atividade e alocação em projetos.
- **Escopo do MVP**: login, registro de jornada, painel do RH, atividade agregada, alocação em projetos e
  exportação AFD.
- **Fora do escopo do MVP**: captura de tela, captura de conteúdo, câmera contínua e integração com folha
  de pagamento.
- **Modelo**: multiempresa, com dados de cada empresa isolados.

## Decisões já tomadas

Vêm do dono do projeto e não devem ser revertidas sem nova conversa.

- **Equipamentos**: a empresa fornece as máquinas; o agente não é instalado em computadores pessoais.
- **Login**: reconhecimento facial, com opção de PIN do crachá ou CPF/RG para quem não quiser usar o rosto.
- **Almoço**: o próprio colaborador registra a saída e a volta. Não há desconto automático.
- **Atividade**: indicador agregado de ativo e ocioso, visível ao colaborador. Alerta quando a ociosidade
  passa de 25 min. Sem captura de tela ou de conteúdo.
- **Piloto**: 50 colaboradores, em Windows e Ubuntu.
- **Perfis**: conta de RH com visão de todos os colaboradores, e conta de colaborador com acesso só ao
  próprio registro.

## Requisitos funcionais

### Colaborador
- **RF01**: login por rosto com prova de vida, ou por PIN do crachá, CPF ou RG.
- **RF02**: registrar entrada, saída, início e fim do almoço.
- **RF03**: escolher o projeto ou a tarefa ao iniciar a jornada.
- **RF04**: ver o próprio saldo de horas e os alertas de ociosidade.
- **RF05**: justificar ociosidade prolongada (reunião, chamada, pausa).
- **RF06**: solicitar ajuste de registro, com justificativa.

### RH
- **RF07**: ver o status em tempo real de todos os colaboradores.
- **RF08**: gerenciar cadastro de colaboradores, equipamentos e contas.
- **RF09**: ver horários, atrasos, faltas e horas extras por período.
- **RF10**: ver a média de tempo ocioso por colaborador e os alertas acima de 25 min.
- **RF11**: ver a alocação de cada colaborador em projetos.
- **RF12**: aprovar ou recusar ajustes, e exportar relatórios e o AFD.
- **RF13**: consultar o log de auditoria de todos os acessos.

### Agente desktop
- **RF14**: iniciar com o sistema operacional, no Windows e no Ubuntu.
- **RF15**: medir a inatividade pela API do sistema operacional.
- **RF16**: funcionar offline, guardar eventos em fila local e sincronizar depois.
- **RF17**: fazer o reconhecimento facial no próprio equipamento, sem enviar a imagem bruta.

## Requisitos não funcionais

Metas a medir no piloto (números iniciais).

- **Segurança**: TLS em todas as conexões; senhas com hash Argon2id; template facial cifrado em repouso;
  controle de acesso por perfil.
- **Privacidade**: coletar só o necessário; retenção de cada tipo de dado definida por escrito; eliminação
  do template facial no desligamento do colaborador.
- **Desempenho**: login facial em até 3 s na máquina do colaborador; heartbeat a cada 60 s.
- **Disponibilidade**: agente funciona offline por até 8 h; backup diário do banco, RPO de 24 h.
- **Compatibilidade**: Windows 11 e Ubuntu 24.04 LTS, com webcam USB comum.
- **Manutenibilidade**: migrações versionadas com Flyway, testes automatizados das regras de jornada e CI
  em cada commit.

## Conformidade legal

Revisão obrigatória por advogado trabalhista e pelo encarregado de dados (DPO) antes do piloto.

### LGPD
- Dado facial é dado pessoal sensível (art. 5º, II); tratamento exige base legal específica (art. 11).
- Candidatas: cumprimento de obrigação legal (registro de jornada) e prevenção à fraude (art. 11, II).
  A escolha precisa ser confirmada.
- Relatório de Impacto (RIPD) antes do piloto (art. 38).
- Direitos do titular: acesso, correção e eliminação do template facial.

### CLT e registro de ponto
- Registro de jornada exigido para empresas com mais de 20 empregados (art. 74).
- Intervalo intrajornada precisa ser efetivamente concedido e registrado (art. 71). Sem desconto automático.
- Portaria MTP 671/2021: requisitos do sistema de ponto e exportação no formato AFD.

### Monitoramento
- Política escrita de uso de equipamento e de monitoramento, assinada antes do piloto.
- Painel do colaborador mostra os mesmos dados de atividade que o RH vê.

## Arquitetura

Cada máquina roda um agente. O servidor guarda os dados e expõe a API ao painel do RH.

Fluxo de login:
1. O agente captura o rosto e faz a prova de vida.
2. O agente gera o embedding e envia à API, sem a imagem.
3. A API compara o embedding com o template cifrado e responde.
4. Se a comparação falhar, o colaborador usa o PIN, o CPF ou o RG.

## Modelo de dados inicial

Cada tabela tem `empresa_id`. Nomes provisórios.

| Entidade        | Campos principais | Observação |
|-----------------|-------------------|------------|
| Empresa         | id, nome, cnpj, fuso_horario | Tenant |
| Usuario         | id, empresa_id, email, perfil (RH ou colaborador), ativo | Login do painel e do agente |
| Colaborador     | id, usuario_id, matricula, cargo, data_admissao, data_desligamento | Dados de jornada |
| Dispositivo     | id, colaborador_id, sistema, serial, ultimo_heartbeat | Um agente por máquina |
| Credencial      | id, colaborador_id, tipo (facial, PIN, CPF/RG), valor_cifrado, ativo | Template cifrado, nunca a foto |
| RegistroPonto   | id, colaborador_id, tipo, momento, origem (agente, RH) | Imutável. Ajustes geram novo registro |
| EventoAtividade | id, colaborador_id, inicio, fim, estado (ativo ou ocioso) | Sem conteúdo |
| Projeto         | id, empresa_id, nome, origem (manual ou Jira/GitHub) | |
| AlocacaoProjeto | id, colaborador_id, projeto_id, inicio, fim | Preenchida ao iniciar a jornada |
| Ajuste          | id, registro_id, justificativa, status, aprovado_por | Aprovação do RH |
| LogAuditoria    | id, usuario_id, acao, alvo, momento, ip | Somente inserção |

## Stack tecnológica

| Camada | Tecnologia | Motivo |
|--------|------------|--------|
| Agente desktop | Electron + TypeScript | Windows e Ubuntu, webcam, reaproveita TS |
| Reconhecimento facial | face-api.js ou MediaPipe, com ONNX Runtime | Roda no cliente. Confirmar licença dos modelos |
| Backend | Java 21 + Spring Boot 3 (Security, Data JPA, Flyway) | Stack dominada |
| Banco | PostgreSQL 16 com pgcrypto | Fuso nativo, JSONB, criptografia |
| Painel RH | Angular + TypeScript | Stack dominada |
| Infra | Docker Compose, Caddy (HTTPS), GitHub Actions | Simples para o MVP |
| Observabilidade | Spring Actuator e logs estruturados | Opcional no MVP |

## Infraestrutura

- **MVP**: uma VM/VPS com 2 vCPU, 4 GB RAM, 40 GB SSD. Docker Compose com API, PostgreSQL e Caddy.
  Backup diário copiado para outro local.
- **Ambientes**: desenvolvimento local, homologação (VM pequena) e produção (VM separada).
- **Crescimento**: banco gerenciado, containers orquestrados, balanceador e réplica de leitura.
- **Rede**: HTTPS obrigatório. Agente só conecta de saída, sem porta aberta nas máquinas.

## Roteiro por fases

Cada fase só começa quando a anterior passa no critério de saída (gate).

1. **Fundação**: backend, banco, autenticação e perfis. Saída: testes de login e cadastro passando.
2. **Agente básico**: login por PIN, entrada, saída e almoço em Windows e Ubuntu. Saída: 5 máquinas
   piloto registrando por uma semana, sem perda de dados offline.
3. **Painel do RH**: status em tempo real, horários, ajustes e relatórios. Saída: RH fecha um período de
   teste sem planilha paralela.
4. **Reconhecimento facial**: prova de vida e alternativa por PIN. Saída: taxa de falha medida e RIPD concluído.
5. **Atividade agregada**: indicador ativo/ocioso, alertas de 25 min. Saída: política assinada e parecer jurídico.
6. **Projetos**: alocação manual e integração Jira/GitHub. Saída: alocação correta em um projeto real.
7. **Fechamento**: cálculo da jornada, banco de horas e AFD. Saída: validação com contador e jurídico.

## Questões em aberto

- Tempo de guarda de registros de ponto, eventos de atividade e templates faciais (jurídico).
- Intervalo mínimo de almoço aceito sem alerta. (Implementado provisoriamente com o mínimo do art. 71 da
  CLT: 1 h acima de 6 h de trabalho, 15 min entre 4 h e 6 h.)
- O limite de 25 min é só alerta ou entra em avaliação? Proposta: só alerta.
- ~~Quem cadastra o PIN do crachá: o RH ou o próprio colaborador?~~ Os dois (ADR 0017): o RH gera um código de
  primeiro acesso e a pessoa cria o próprio PIN; o RH ainda pode definir um PIN se precisar.

## Riscos

| Risco | Mitigação |
|-------|-----------|
| Falsa rejeição facial (iluminação, óculos, boné) | Cadastro com várias fotos e alternativa por PIN |
| Fraude com foto ou vídeo | Prova de vida no agente |
| Vazamento de dados biométricos | Template cifrado, dados mínimos e RIPD |
| Ociosidade no Ubuntu depende do ambiente gráfico (Wayland ≠ X11) | Testar cedo nos dois |
| Conflito trabalhista se monitoramento for visível só ao RH | Transparência e política assinada |
| Licença de modelos faciais pode proibir uso comercial | Verificar antes de escolher |
