# Infraestrutura do piloto

Roteiro completo de produção (servidor, segredos, rotinas, monitoramento, teste de invasão):
[docs/operacao/producao.md](../docs/operacao/producao.md).

Uma VM (2 vCPU, 4 GB, 40 GB SSD) com Docker roda tudo: API, PostgreSQL 16 e Caddy (HTTPS automático).
O banco não publica porta; só a 80/443 do Caddy ficam abertas.

## Primeira subida

```bash
cd infra
cp .env.example .env
```

Preencha o `.env` (domínio apontando para a VM, senhas geradas com `openssl rand`, dados da empresa e da
conta de RH) e suba:

```bash
docker compose up -d --build
```

Depois que a conta de RH existir, apague `PONTO_BOOTSTRAP_RH_SENHA` do `.env`.

## Backup (RPO de 24 h)

`scripts/backup.sh` faz `pg_dump`, confere o arquivo, copia para fora da VM (rclone, se
`BACKUP_DESTINO_REMOTO` estiver definido) e guarda 14 dias localmente. Agende no cron:

```bash
15 3 * * * /opt/ponto-eletronico/infra/scripts/backup.sh >> /var/log/ponto-backup.log 2>&1
```

Teste a restauração em homologação pelo menos uma vez antes do piloto (`scripts/restaurar.sh`).

## Ambientes

Desenvolvimento local, homologação (VM pequena) e produção (VM separada), cada um com seu `.env`.
