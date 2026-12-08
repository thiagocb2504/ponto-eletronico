# 0004 — Login do agente: token de dispositivo + credencial

- **Status**: Substituída por [0011](0011-tudo-no-navegador.md) (o dispositivo agora é um navegador autorizado)
- **Data**: 2026-12-07

## Contexto
O agente roda só em máquinas da empresa, cada uma vinculada a um colaborador. PIN de 4 dígitos sozinho
é fácil de adivinhar; CPF e RG não são segredos fortes.

## Decisão
- O RH cadastra o dispositivo no painel (`POST /api/rh/dispositivos`) e recebe um **token de dispositivo**
  (256 bits aleatórios) que aparece uma única vez. O banco guarda só o SHA-256.
- O agente guarda o token cifrado pelo cofre do sistema (Electron `safeStorage`: DPAPI no Windows,
  libsecret no Ubuntu).
- Login no agente = serial + token do dispositivo + (PIN, CPF ou RG). O servidor confere que a credencial é do
  colaborador vinculado àquele dispositivo.
- **Ponto só é registrado com token emitido para um dispositivo** (claim `dispositivo`). O token do painel
  web serve para consultar saldo, nunca para bater ponto. Isso garante a decisão "equipamento da empresa".
- O login facial (fase 4) entra no mesmo endpoint: o agente envia o embedding, nunca a imagem.

## Consequências
- Trocar de máquina exige o RH cadastrar o novo dispositivo.
- Quem tem o PIN de outra pessoa ainda precisaria da máquina dela.
