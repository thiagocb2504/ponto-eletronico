#!/usr/bin/env bash
# Restaura um backup no banco do compose. APAGA os dados atuais do banco 'ponto'.
#   ./restaurar.sh backups/ponto-20261207T031500Z.dump
set -euo pipefail

ARQUIVO="${1:?informe o arquivo .dump}"
PASTA_INFRA="$(cd "$(dirname "$0")/.." && pwd)"

read -r -p "Isto substitui TODOS os dados atuais. Digite RESTAURAR para continuar: " CONFIRMA
[ "$CONFIRMA" = "RESTAURAR" ] || { echo "Cancelado."; exit 1; }

docker compose -f "$PASTA_INFRA/docker-compose.yml" stop api
docker compose -f "$PASTA_INFRA/docker-compose.yml" exec -T postgres \
  pg_restore -U ponto -d ponto --clean --if-exists --no-owner < "$ARQUIVO"
docker compose -f "$PASTA_INFRA/docker-compose.yml" start api
echo "Restauração concluída."
