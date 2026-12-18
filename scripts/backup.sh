#!/usr/bin/env bash
# Consistent backup of the database and the stored files (spec OP-06).
#
#   ./scripts/backup.sh                         # development stack (plain `docker compose`)
#   COMPOSE_CMD="docker compose -f compose.yaml -f compose.prod.yaml" ./scripts/backup.sh
#
# Writes backups/<timestamp>/ with db.dump (pg_dump custom format), files.tar, counts.txt (row counts
# that restore.sh compares after a restore) and SHA256SUMS. The database is dumped first and the
# files after it, so every row of the dump has its file; a file uploaded in between is only an orphan.
#
# Variables (all optional):
#   COMPOSE_CMD            how to call Compose (default: docker compose)
#   BACKUP_DIR             where backups go (default: ./backups, mode 700, never committed)
#   BACKUP_KEEP_DAYS       delete backups older than this (default: 14)
#   BACKUP_HEARTBEAT_URL   called with GET after a successful run, so an external monitor can alert
#                          when a backup did NOT run (spec OP-04)
#
# The backup is NOT encrypted here: keep BACKUP_DIR on an encrypted disk and ship it off-site with a
# tool that encrypts and deduplicates (restic or borg, spec OP-06/OP-07); see docs/runbooks/restore.md.
set -euo pipefail
cd "$(dirname "$0")/.."

COMPOSE_CMD=${COMPOSE_CMD:-docker compose}
BACKUP_DIR=${BACKUP_DIR:-./backups}
KEEP_DAYS=${BACKUP_KEEP_DAYS:-14}
stamp=$(date +%Y%m%d-%H%M%S)
final="$BACKUP_DIR/$stamp"
work="$final.partial"

umask 077
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
mkdir "$work"
# A failed run leaves nothing that looks like a backup.
trap 'rm -rf "$work"' EXIT

# Row counts of the tables a restore must bring back whole. The same text is produced by restore.sh.
counts() {
  $COMPOSE_CMD exec -T db sh -c 'psql -X -At -p "$PGPORT" -U "$POSTGRES_USER" -d "$1"' _ "$1" <<'SQL'
SELECT 'users ' || count(*) FROM users;
SELECT 'clients ' || count(*) FROM clients;
SELECT 'proposals ' || count(*) FROM proposals;
SELECT 'projects ' || count(*) FROM projects;
SELECT 'files ' || count(*) FROM files;
SELECT 'files_bytes ' || coalesce(sum(size), 0) FROM files;
SELECT 'events ' || count(*) FROM events;
SQL
}

echo "Dumping the database..."
$COMPOSE_CMD exec -T db sh -c 'pg_dump -p "$PGPORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' </dev/null >"$work/db.dump"
db_name=$($COMPOSE_CMD exec -T db sh -c 'printf %s "$POSTGRES_DB"' </dev/null)
counts "$db_name" >"$work/counts.txt"

echo "Archiving the files..."
$COMPOSE_CMD run --rm --no-deps -T --entrypoint tar worker -C /data/files -cf - . </dev/null >"$work/files.tar"
printf 'files_on_disk %s\n' "$(tar -tf "$work/files.tar" | grep -v '/$' | grep -vc '^\./tmp/' || true)" >>"$work/counts.txt"

(cd "$work" && sha256sum db.dump files.tar counts.txt >SHA256SUMS)
trap - EXIT
mv "$work" "$final"
echo "Backup written to $final"

# Rotation: only directories this script created (timestamp names).
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -name '20*-*' -mtime +"$KEEP_DAYS" -exec rm -rf {} +

if [ -n "${BACKUP_HEARTBEAT_URL:-}" ]; then
  curl -fsS -m 10 --retry 3 -o /dev/null "$BACKUP_HEARTBEAT_URL" || echo "WARNING: the heartbeat call failed" >&2
fi
