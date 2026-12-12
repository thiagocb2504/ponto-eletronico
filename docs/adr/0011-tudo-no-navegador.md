# 0011 — Tudo no navegador: sem agente desktop

- **Status**: Aceita (decisão do dono do projeto). Exceção: ponto pelo celular para quem o RH liberar ([0020](0020-ponto-pelo-celular.md)).
- **Data**: 2026-12-07
- **Substitui**: [0004](0004-login-do-agente-e-dispositivo.md) e [0006](0006-fila-offline-e-login-offline.md)

## Contexto
O plano inicial previa um agente Electron instalado em cada máquina. O dono do projeto decidiu que o sistema
inteiro roda no navegador (Chrome), por ser mais fácil de implantar, atualizar e usar.

## Decisão
- O ponto é batido na própria aplicação web (`/ponto`). Não há instalação nas máquinas.
- **Equipamento da empresa** continua sendo a regra: o RH registra o computador na página do colaborador e
  recebe um **link de ativação** (`/ativar#serial=...&token=...`), que abre no Chrome daquela máquina. O navegador
  guarda serial e token no `localStorage`. O token vai no fragmento (`#`), que o navegador não envia ao servidor.
- Só uma sessão iniciada num navegador autorizado, **do próprio colaborador**, recebe o claim `dispositivo` no
  JWT e pode chamar `POST /api/ponto/registros`. Em qualquer outro navegador o colaborador só consulta saldo e
  pede ajustes.
- Login no navegador autorizado: PIN do crachá, CPF ou RG (`POST /api/auth/dispositivo`), ou e-mail e senha
  com a autorização junto (`POST /api/auth/login` com `serial` e `tokenDispositivo`).
- Fila offline no `localStorage`: a marcação é guardada antes do envio e reenviada a cada 30 s e no evento
  `online`. O id gerado no navegador mantém o envio idempotente (ADR 0005).
- Heartbeat a cada 60 s enquanto o sistema está aberto no navegador autorizado: o RH vê o computador
  online/offline em "Agora".

## O que muda em relação ao agente
| Requisito | Antes (agente) | Agora (navegador) |
|-----------|----------------|-------------------|
| RF14 iniciar com o SO | Sim | **Não se aplica.** Pode-se configurar o Chrome para abrir o sistema ao iniciar |
| RF15 inatividade pela API do SO | `powerMonitor` | **Mais limitado**: Idle Detection API do Chrome (pede permissão e só funciona com o navegador aberto). Validar na fase 5 |
| RF16 offline | Login offline + fila em disco | Fila no `localStorage`; **só funciona com a sessão já aberta** (o login exige servidor) |
| RF17 facial no equipamento | No agente | No navegador (câmera via `getUserMedia`, modelo em WebAssembly). Imagem continua sem sair da máquina |

## Riscos aceitos
- Limpar os dados do navegador apaga a autorização e eventuais marcações ainda não enviadas. A tela de ponto
  avisa enquanto houver marcação pendente.
- O token fica no `localStorage`, legível por um eventual XSS. Mitigação: CSP `script-src 'self'` no Caddy e
  nenhum HTML vindo de usuário.
- O valor `AGENTE` em `registro_ponto.origem` foi mantido (o registro é imutável); hoje significa "marcado pelo
  próprio colaborador".
