#!/usr/bin/env bash
# Production update: back up, build, migrate and start, then check health.
#
#   ./scripts/deploy.sh               # needs .env and the Traefik `proxy` network
#   SKIP_BACKUP=1 ./scripts/deploy.sh # only when you have a backup from minutes ago
#
# Migrations run in the one-shot `migrate` service with the DDL role before the api starts; the api
# only starts when they succeed. A failed migration leaves the previous containers running.
# To roll back, see docs/runbooks/migration-rollback.md.
set -euo pipefail
cd "$(dirname "$0")/.."

export COMPOSE_CMD=${COMPOSE_CMD:-docker compose -f compose.yaml -f compose.prod.yaml}

[ -f .env ] || { echo ".env is missing (run ./scripts/init-env.sh and fill in the production values)." >&2; exit 1; }

echo "Checking the configuration..."
$COMPOSE_CMD config -q

if [ "${SKIP_BACKUP:-0}" != "1" ]; then
  echo "Backing up before the change..."
  ./scripts/backup.sh
fi

echo "Building..."
$COMPOSE_CMD build

echo "Starting (waits for every healthcheck)..."
$COMPOSE_CMD up -d --wait --remove-orphans

echo "Checking the api..."
$COMPOSE_CMD exec -T api node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 38201) + '/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
$COMPOSE_CMD ps
echo "Done. Watch the logs for a few minutes: $COMPOSE_CMD logs -f --tail 50 api worker"
