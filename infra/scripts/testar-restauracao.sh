#!/usr/bin/env bash
# Prova mensal de que o backup volta (backup que nunca foi restaurado não é backup). Não toca no banco de produção:
# sobe um PostgreSQL descartável, restaura o último .dump e confere tabelas e contagens.
#   0 5 1 * * /opt/ponto-eletronico/infra/scripts/testar-restauracao.sh >> /var/log/ponto-restauracao.log 2>&1
set -euo pipefail

PASTA_INFRA="$(cd "$(dirname "$0")/.." && pwd)"
PASTA_BACKUP="${PASTA_BACKUP:-$PASTA_INFRA/backups}"
ULTIMO="$(ls -1t "$PASTA_BACKUP"/ponto-*.dump 2>/dev/null | head -1)"
[ -n "$ULTIMO" ] || { echo "$(date -u +%FT%TZ) ERRO: nenhum backup em $PASTA_BACKUP"; exit 1; }

NOME="ponto-teste-restauracao-$$"
trap 'docker rm -f "$NOME" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$NOME" -e POSTGRES_PASSWORD=teste -e POSTGRES_DB=ponto postgres:16-alpine >/dev/null
for _ in $(seq 1 30); do
  docker exec "$NOME" pg_isready -U postgres -d ponto >/dev/null 2>&1 && break
  sleep 2
done

docker exec -i "$NOME" pg_restore -U postgres -d ponto --no-owner < "$ULTIMO"
CONTAGENS="$(docker exec "$NOME" psql -U postgres -d ponto -tAc \
  "select (select count(*) from empresa) || ' empresas, ' || (select count(*) from registro_ponto) || ' marcações, ' ||
          (select max(version) from flyway_schema_history where success) || ' = versão do banco'")"
echo "$(date -u +%FT%TZ) restauração ok: $(basename "$ULTIMO") -> $CONTAGENS"
