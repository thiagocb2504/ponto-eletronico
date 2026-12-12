#!/usr/bin/env bash
# Backup diário do PostgreSQL (RPO de 24 h). Agendar no cron da VM:
#   15 3 * * * /opt/ponto-eletronico/infra/scripts/backup.sh >> /var/log/ponto-backup.log 2>&1
# Guarda 14 dias localmente e copia para fora da VM com rclone, se BACKUP_DESTINO_REMOTO estiver definido.
set -euo pipefail

PASTA_INFRA="$(cd "$(dirname "$0")/.." && pwd)"
PASTA_BACKUP="${PASTA_BACKUP:-$PASTA_INFRA/backups}"
RETENCAO_DIAS="${RETENCAO_DIAS:-14}"
CARIMBO="$(date -u +%Y%m%dT%H%M%SZ)"
ARQUIVO="$PASTA_BACKUP/ponto-$CARIMBO.dump"

# shellcheck disable=SC1091
[ -f "$PASTA_INFRA/.env" ] && set -a && . "$PASTA_INFRA/.env" && set +a

mkdir -p "$PASTA_BACKUP"
chmod 700 "$PASTA_BACKUP"

docker compose -f "$PASTA_INFRA/docker-compose.yml" exec -T postgres \
  pg_dump -U ponto -d ponto --format=custom --compress=9 > "$ARQUIVO.parcial"
mv "$ARQUIVO.parcial" "$ARQUIVO"
chmod 600 "$ARQUIVO"

# Confere que o arquivo é um dump válido antes de confiar nele.
docker compose -f "$PASTA_INFRA/docker-compose.yml" exec -T postgres pg_restore --list < "$ARQUIVO" > /dev/null

if [ -n "${BACKUP_DESTINO_REMOTO:-}" ]; then
  # Fora da VM, o backup só sai cifrado (age): quem tem o bucket não lê os dados sem a chave privada.
  if [ -z "${BACKUP_AGE_DESTINATARIO:-}" ]; then
    echo "$(date -u +%FT%TZ) ERRO: defina BACKUP_AGE_DESTINATARIO (age-keygen) para copiar o backup para fora da VM" >&2
    exit 1
  fi
  age -r "$BACKUP_AGE_DESTINATARIO" -o "$ARQUIVO.age" "$ARQUIVO"
  rclone copy "$ARQUIVO.age" "$BACKUP_DESTINO_REMOTO"
  rm -f "$ARQUIVO.age"
fi

find "$PASTA_BACKUP" -name 'ponto-*.dump' -mtime +"$RETENCAO_DIAS" -delete
echo "$(date -u +%FT%TZ) backup ok: $ARQUIVO"
