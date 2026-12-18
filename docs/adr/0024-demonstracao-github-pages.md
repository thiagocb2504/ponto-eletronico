# 0024 — Demonstração no GitHub Pages

- **Status**: Aceita.
- **Data**: 2026-12-17

## Contexto
Para portfólio, o sistema precisa abrir num link, sem servidor, banco ou cadastro. O GitHub Pages só serve arquivos.

## Decisão
- Build separada (`npm run build:demo`, `VITE_DEMO=true` em `web/.env.demo`): `nucleo/api.ts` atende as mesmas rotas
  dentro do navegador (`web/src/demo/servidor.ts`), com uma empresa **fictícia** gerada a cada dia (`demo/dados.ts`)
  e guardada só no `localStorage` de quem visita. O cálculo de jornada da demo (`demo/jornada.ts`) é uma versão
  simplificada; o que vale é o do backend.
- A build normal **não** inclui nada de `src/demo` (import dinâmico atrás de `import.meta.env.VITE_DEMO`).
- O que precisa de servidor e certificado (PDF assinado, AFD, AEJ, importação do Jira/GitHub) responde com uma
  explicação na demonstração.
- Deploy pelo workflow `.github/workflows/pages.yml` a cada push na `main`. App em `/ponto-eletronico/`
  (`basename` do roteador e `BASE_URL` nos caminhos de modelos e logo); `404.html` = `index.html` para links diretos.
