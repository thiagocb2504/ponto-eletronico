# 0006 — Fila offline e login offline no agente

- **Status**: Substituída por [0011](0011-tudo-no-navegador.md)
- **Data**: 2026-12-07

## Contexto
RF16 e o requisito de disponibilidade pedem que o agente funcione até 8 h sem rede, sem perder marcações.

## Decisão
- **Fila**: toda marcação entra primeiro num arquivo JSON local (`fila-ponto.json` no `userData`), gravado de
  forma atômica (arquivo temporário + `fsync` + `rename`). Só sai da fila quando o servidor responde
  `CRIADO` ou `DUPLICADO`. `REJEITADO` vai para `ponto-rejeitados.json` e aparece para o colaborador pedir ajuste.
- Sincronização a cada 30 s e logo após cada marcação, em lotes de 200.
- **Login offline**: após um login online, o agente guarda `scrypt(valor, sal)` da credencial usada. Sem rede,
  aceita o login se o valor bater. A credencial digitada fica só em memória durante a sessão offline, para trocar
  por um token assim que a rede voltar e enviar a fila.
- JSON em vez de SQLite: volume pequeno (dezenas de eventos por dia) e evita módulo nativo para recompilar
  por versão do Electron.

## Riscos aceitos
- Um PIN de 4 dígitos com hash local pode ser descoberto por força bruta por quem tem acesso ao disco.
  O risco é baixo (a máquina é do próprio colaborador e o servidor ainda exige o token do dispositivo), mas
  deve constar no RIPD.
- Marcação offline usa o relógio da máquina. O servidor recusa horários no futuro e guarda `recebido_em`.
