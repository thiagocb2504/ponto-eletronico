# Web — painel do RH e tela de ponto

React 19 + TypeScript, Vite, React Router 7 e TanStack Query. Consome a API do `backend/` (ADR 0012).

```bash
npm ci
npm start        # http://localhost:4200, com proxy de /api para o backend em :8080
npm test
npm run build
```

| Rota | Quem | Requisito |
|------|------|-----------|
| `/login` | todos | RF01: e-mail e senha; PIN, CPF ou RG no navegador autorizado |
| `/ativar` | RH, no computador do colaborador | Autoriza aquele navegador a bater ponto |
| `/ponto` | navegador autorizado | RF02, RF16: bater ponto, fila offline no localStorage |
| `/status` | RH | RF07: quem está trabalhando agora |
| `/colaboradores`, `/colaboradores/:id` | RH | RF08, RF09: cadastro, espelho, PIN, computadores, desligamento |
| `/ajustes` | RH | RF12 |
| `/auditoria` | RH | RF13 |
| `/meu-ponto` | quem bate ponto | RF04, RF06 |

Logo e ícones (a partir da raiz): a logo verde sai da original pelo mapa de cores da paleta, e os ícones saem dela.

```bash
python3 web/scripts/recolorir-logo.py docs/marca/logo-original.png docs/marca/logo-pistachio.png
python3 web/scripts/gerar-icones.py docs/marca/logo-pistachio.png web/public
```
