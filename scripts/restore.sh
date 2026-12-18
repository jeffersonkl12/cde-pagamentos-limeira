#!/usr/bin/env bash
# Restores a backup made by backup.sh and checks it (spec OP-08).
#
#   ./scripts/restore.sh backups/20260101-034500              # rehearsal: restores into a scratch database
#   ./scripts/restore.sh backups/20260101-034500 --production # REPLACES the live database and files
#
# Rehearsal (default): creates the database "<name>_restore_check", loads the dump, compares the row
# counts with counts.txt, extracts the files in a temporary folder and checks the SHA-256 of every
# stored file against the database. It touches neither the live database nor the files volume.
# Run it monthly and write down the time it prints (spec OP-08).
#
# --production: stops api, worker and converter, replaces the database and the files volume content,
# starts them again. Asks you to type a confirmation. Take a fresh backup first.
#
# COMPOSE_CMD selects the stack, as in backup.sh.
set -euo pipefail
cd "$(dirname "$0")/.."

COMPOSE_CMD=${COMPOSE_CMD:-docker compose}
backup=${1:?usage: restore.sh <backup-folder> [--production]}
mode=${2:-rehearsal}
started=$(date +%s)

[ -d "$backup" ] || { echo "No such backup folder: $backup" >&2; exit 2; }

echo "Checking the checksums..."
(cd "$backup" && sha256sum --check --quiet SHA256SUMS)

# `exec -T` reads standard input, so every call that has none of its own gets /dev/null: otherwise it
# would swallow the confirmation typed (or piped) further down.
live_db=$($COMPOSE_CMD exec -T db sh -c 'printf %s "$POSTGRES_DB"' </dev/null)
admin_sql() { $COMPOSE_CMD exec -T db sh -c 'psql -X -v ON_ERROR_STOP=1 -At -p "$PGPORT" -U "$POSTGRES_USER" -d postgres -c "$1"' _ "$1" </dev/null; }
restore_into() {
  $COMPOSE_CMD exec -T db sh -c 'pg_restore -p "$PGPORT" -U "$POSTGRES_USER" -d "$1" --exit-on-error' _ "$1" <"$backup/db.dump"
}
counts_of() {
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

files_of() {
  $COMPOSE_CMD exec -T db sh -c 'psql -X -At -F " " -p "$PGPORT" -U "$POSTGRES_USER" -d "$1"' _ "$1" <<'SQL'
SELECT storage_key, sha256 FROM files WHERE status <> 'orphan';
SQL
}

if [ "$mode" = "--production" ]; then
  echo "This REPLACES the database \"$live_db\" and everything in the files volume with $backup."
  printf 'Type RESTORE %s to continue: ' "$live_db"
  read -r answer
  [ "$answer" = "RESTORE $live_db" ] || { echo "Cancelled." >&2; exit 1; }
  $COMPOSE_CMD stop api worker converter 2>/dev/null || $COMPOSE_CMD stop api worker
  admin_sql "DROP DATABASE IF EXISTS \"$live_db\" WITH (FORCE)"
  admin_sql "CREATE DATABASE \"$live_db\""
  restore_into "$live_db"
  # Empties the volume and unpacks the archive inside it; the volume itself is kept.
  $COMPOSE_CMD run --rm --no-deps -T --entrypoint sh worker -c 'find /data/files -mindepth 1 -delete && tar -C /data/files -xf -' <"$backup/files.tar"
  $COMPOSE_CMD up -d --wait api worker
  target=$live_db
else
  target="${live_db}_restore_check"
  echo "Rehearsal: restoring into the scratch database \"$target\"..."
  admin_sql "DROP DATABASE IF EXISTS \"$target\" WITH (FORCE)"
  admin_sql "CREATE DATABASE \"$target\""
  restore_into "$target"
fi

echo "Comparing the row counts..."
expected=$(grep -v '^files_on_disk ' "$backup/counts.txt")
actual=$(counts_of "$target")
if [ "$expected" != "$actual" ]; then
  echo "MISMATCH between the backup and the restored database:" >&2
  diff <(printf '%s\n' "$expected") <(printf '%s\n' "$actual") >&2 || true
  exit 1
fi

echo "Checking the files against their SHA-256..."
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
tar -C "$scratch" -xf "$backup/files.tar"
missing=0
wrong=0
checked=0
while read -r key sum; do
  [ -n "$key" ] || continue
  path="$scratch/${key:0:2}/$key"
  checked=$((checked + 1))
  if [ ! -f "$path" ]; then
    missing=$((missing + 1)); echo "missing: $key" >&2
  elif [ "$(sha256sum "$path" | cut -d' ' -f1)" != "$sum" ]; then
    wrong=$((wrong + 1)); echo "different: $key" >&2
  fi
done < <(files_of "$target" | tr -d '\r')

if [ "$missing" -ne 0 ] || [ "$wrong" -ne 0 ]; then
  echo "FAILED: $checked files checked, $missing missing, $wrong different." >&2
  exit 1
fi

if [ "$mode" != "--production" ]; then
  admin_sql "DROP DATABASE \"$target\" WITH (FORCE)"
fi
echo "OK: counts match and $checked files verified in $(( $(date +%s) - started )) s (write this time in the rehearsal log)."
