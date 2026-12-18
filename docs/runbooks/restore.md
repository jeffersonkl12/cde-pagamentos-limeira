# Restore a backup (spec OP-06, OP-08)

**When:** data was lost or corrupted, the server was replaced, or it is the monthly rehearsal. A backup nobody has restored is not a backup: rehearse every month and write the time it took.

## Backups

`scripts/backup.sh` writes `backups/<timestamp>/` with:

| File | What |
| --- | --- |
| `db.dump` | `pg_dump` in custom format (owners and privileges included) |
| `files.tar` | everything under the files volume (`/data/files`) |
| `counts.txt` | row counts and the number of files on disk, used to check a restore |
| `SHA256SUMS` | checksums of the three files above |

Run it daily at 03:45 (after other jobs on the host), for example with cron:

```cron
45 3 * * *  cd /srv/cde && COMPOSE_CMD="docker compose -f compose.yaml -f compose.prod.yaml" BACKUP_DIR=/srv/backups BACKUP_HEARTBEAT_URL=https://monitor.example/api/push/xxxx ./scripts/backup.sh >> /var/log/cde-backup.log 2>&1
```

The script keeps 14 days (`BACKUP_KEEP_DAYS`). It does **not** encrypt: keep `BACKUP_DIR` on an encrypted disk with mode 700 (the script sets it), and copy it **off-site** every day with a tool that encrypts and deduplicates (restic or borg), to another provider or region (spec OP-07). A single server is a single point of failure.

## Rehearsal (touches nothing live)

```bash
export COMPOSE_CMD="docker compose -f compose.yaml -f compose.prod.yaml"
./scripts/restore.sh /srv/backups/20260101-034500
```

It checks the checksums, loads the dump into a scratch database (`<name>_restore_check`), compares the row counts with `counts.txt`, unpacks the files in a temporary folder and compares the SHA-256 of every stored file with the database. It prints `OK: ... in N s`: write `N`, the date and your name in the rehearsal log. Any `MISMATCH`, `missing` or `different` line is a failed rehearsal: find out why before the next backup rotates the good copy away.

## Real restore

1. Decide what to restore and say so to the people who use the system: it stops the api for several minutes and loses everything done after the backup.
2. Take a fresh backup of the current state first (`./scripts/backup.sh`), even if it is damaged: it may be useful later.
3. Run:

   ```bash
   ./scripts/restore.sh /srv/backups/20260101-034500 --production
   ```

   It asks you to type `RESTORE <database name>`. It stops `api`, `worker` and `converter`, recreates the database from the dump, empties the files volume and unpacks the archive into it, starts `api` and `worker` and runs the same checks as the rehearsal.
4. Start the converter again if you use it: `$C --profile ifc up -d converter`.
5. If the backup is older than the running code, the `migrate` service applies the missing migrations on the next `up`. Check with `$C ps` and `GET /health`.
6. Tell the people what time range was lost. Messages that were sent from the outbox after the backup may be sent again (e-mails): that is expected.

## Restoring to a new server

Install Docker, copy the repository and `.env` (from your secret store, never from the backup: the backup has no secrets), run `docker compose ... up -d db`, then the real restore above. `MFA_KEY` must be the **same** as before: with another key every enrolled second factor is unreadable and people must enroll again (see [mfa-reset.md](mfa-reset.md)).
