# Colocar em produção

Roteiro para o piloto (50 pessoas) e para os primeiros clientes. Tudo roda numa VM com Docker Compose
(`infra/`): PostgreSQL 16, API (Java 21) e Caddy (HTTPS automático + interface web).

## 1. Servidor
- VM no Brasil (LGPD: sem transferência internacional), 2 vCPU, 4 GB de RAM, 40 GB SSD, Ubuntu 24.04 LTS.
  Aguenta folgado algumas centenas de pessoas; acima disso, banco gerenciado e duas instâncias da API.
- Firewall: só 22 (SSH com chave, sem senha), 80 e 443. O banco e a porta de gestão (8081) nunca são publicados.
- Atualizações automáticas de segurança (`unattended-upgrades`), Docker e `age` + `rclone` instalados.
- DNS: registro A do domínio apontando para a VM antes do primeiro `docker compose up`.

## 2. Segredos (`infra/.env`, fora do git)
```bash
openssl rand -base64 24   # DB_SENHA
openssl rand -base64 48   # PONTO_JWT_SEGREDO
openssl rand -base64 32   # PONTO_CHAVE_BIOMETRIA
openssl rand -base64 32   # PONTO_CHAVE_DADOS (diferente da anterior)
age-keygen -o chave-backup.txt   # guarde o arquivo FORA da VM; a linha "public key" vai em BACKUP_AGE_DESTINATARIO
```
Guarde cópia das chaves num cofre (ex.: gerenciador de senhas da empresa). Perder `PONTO_CHAVE_DADOS` torna os CPFs
ilegíveis; perder a biométrica obriga todos a recadastrar o rosto.

Certificado ICP-Brasil do REP-P: copie o `.p12` para `infra/segredos/` (pasta ignorada pelo git, montada só leitura)
e use `PONTO_REP_CERTIFICADO=/run/segredos/arquivo.p12`.

## 3. Subir
```bash
cd /opt/ponto-eletronico/infra && cp .env.example .env && nano .env
docker compose up -d --build
docker compose --profile monitoramento up -d    # Prometheus, Alertmanager e sondagem externa
```
Depois do primeiro login do RH, apague `PONTO_BOOTSTRAP_RH_SENHA` do `.env`.

## 4. Rotinas (crontab do root)
```
15 3 * * * /opt/ponto-eletronico/infra/scripts/backup.sh >> /var/log/ponto-backup.log 2>&1
0 5 1 * *  /opt/ponto-eletronico/infra/scripts/testar-restauracao.sh >> /var/log/ponto-restauracao.log 2>&1
```
- Backup diário (RPO 24 h), conferido com `pg_restore --list`, 14 dias na VM e cópia cifrada (age) fora dela.
- Teste de restauração mensal num PostgreSQL descartável. Se falhar, o log mostra; ligue um alerta nele.

## 5. Monitoramento e alertas
`infra/monitoramento/`: Prometheus lê `/actuator/prometheus` (porta 8081, interna) e sonda o site de fora
(blackbox). Alertas: API fora do ar, site fora do ar, certificado HTTPS vencendo, erros 5xx acima de 2%, marcação
lenta (p95 > 1 s), pool de conexões esgotando e memória alta. Troque o destino em `alertmanager.yml` (Slack, Teams,
Discord ou um tópico do ntfy.sh) e o domínio em `prometheus.yml`.

Para quem está de fora, um serviço de "uptime" (UptimeRobot, Better Stack) apontando para
`https://SEU_DOMINIO/actuator/health` vira a página de status pública.

## 6. Várias instâncias
O limitador de login já fica no banco (`tentativa_login`), o NSR usa trava de linha e o JWT não tem estado: dá para
rodar duas APIs atrás do Caddy (`reverse_proxy api1:8080 api2:8080`). As tarefas de fundo (limpeza do limitador e os
eventos de disponibilidade do AFD) podem rodar nas duas sem estrago.

## 7. Antes do primeiro cliente: teste de invasão
Os itens abaixo já têm teste automatizado em `backend/.../api/SegurancaTest.java` (e `FacialTest`,
`Fase5e6Test`), que roda em todo build: isolamento (varre todas as rotas com id, em todos os métodos, com tokens de
outra empresa), JWT `none`/assinatura trocada/vencido, força bruta no PIN e no código de primeiro acesso, replay do
vetor facial, imutabilidade, cabeçalhos/CORS e chaves no repositório. Isso **não** substitui o teste de terceiros.
Contratar terceiros (com relatório) cobrindo pelo menos:
- [ ] Isolamento entre empresas: trocar ids de outra empresa em todas as rotas `/api/rh`, `/api/equipe`, `/api/ponto`.
- [ ] Gestor fora da própria equipe; colaborador em rotas de RH.
- [ ] Força bruta em login, PIN, CPF, código de primeiro acesso (limitador: 5 falhas em 15 min).
- [ ] JWT: algoritmo `none`, assinatura trocada, token vencido, token de outra empresa.
- [ ] Login facial: replay do vetor, foto/vídeo (prova de vida), troca do `serial` do navegador autorizado.
- [ ] Ponto pelo celular: localização falsa (esperado: aceita e mede; não confiar só nela).
- [ ] CSV/AFD: injeção de fórmula, caracteres fora do ISO-8859-1, nomes com `|`.
- [ ] Cabeçalhos (CSP, HSTS, Permissions-Policy), TLS, cookies (não usamos), CORS.
- [ ] Imutabilidade: tentar UPDATE/DELETE em `registro_ponto`, `marcacao_rep`, `log_auditoria` pela aplicação.
- [ ] Segredos: nada de chave em log, imagem Docker ou repositório.

## 8. Checklist de entrada no ar
- [ ] HTTPS válido, `/actuator/health` responde de fora e nada mais do Actuator responde.
- [ ] Backup rodou e o teste de restauração passou.
- [ ] Alerta de teste chegou no canal da equipe.
- [ ] Fiscalização (tela do RH) sem pendência: INPI, certificado, local, CPF de todos.
- [ ] Termos e política revisados pelo jurídico e com a versão certa em `PrivacidadeService.VERSAO_TERMOS`.
