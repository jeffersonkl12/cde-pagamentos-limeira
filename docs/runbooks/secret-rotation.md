# Rotate secrets (spec SEG-10)

Secrets live only in `.env` (mode 600, outside git and images). Rotate on a schedule (yearly), when someone with access leaves, and **immediately** after any suspicion (see [security-incident.md](security-incident.md)). Take a backup first.

| Secret | Variable | Effect of rotating |
| --- | --- | --- |
| Database app password | `DB_APP_PASSWORD` | api, worker and converter reconnect with the new value |
| Database migration password | `DB_MIGRATOR_PASSWORD` | only the next `migrate` run |
| Database admin password | `DB_ADMIN_PASSWORD` | only `docker compose exec db` and backups (they use the local socket and need no password) |
| SMTP | `SMTP_USER`, `SMTP_PASSWORD` | see [change-smtp.md](change-smtp.md) |
| n8n webhook | `N8N_SECRET` | change it in n8n first, then here; events queued meanwhile are retried |
| Second-factor key | `MFA_KEY` | **see below: it needs a decision** |
| Sessions | none | `UPDATE sessions` below ends every session |

## Database passwords

PostgreSQL stores the password inside the volume, so changing `.env` alone breaks the connection. Change both, in this order:

```bash
# 1. New password, typed without echo (never in the shell history or an argument list)
read -rs NEW; echo
# psql substitutes :'pw' only in what it reads from standard input, not in -c
printf "ALTER ROLE cde_app PASSWORD :'pw';\n" | $C exec -T db sh -c 'psql -X -v ON_ERROR_STOP=1 -v pw="$1" -p "$PGPORT" -U "$POSTGRES_USER" -d postgres' _ "$NEW"
# 2. Put the same value in .env as DB_APP_PASSWORD (edit the file by hand), then:
$C up -d --force-recreate api worker
```

`$NEW` ends up in the process list of the host for a moment; do it on a server where only trusted people have a shell. The role names are `DB_APP_USER` (default `cde_app`) and `DB_MIGRATOR_USER` (`cde_migrator`). Check `$C ps` and `GET /health` afterwards. Old connections made with the old password stay open until the containers restart, which `--force-recreate` does.

## End every session

Use it after a suspected leak. Everybody signs in again.

```bash
$C exec -T db sh -c 'psql -X -p "$PGPORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "DELETE FROM sessions"'
```

## MFA_KEY

`MFA_KEY` encrypts the TOTP secrets in the table `user_mfa`. There is **no in-place re-encryption**: with a new key the stored secrets can no longer be read, so every enrolled person has to enroll again.

- Key only suspected (the database was **not** copied): do not rotate, it adds nothing.
- Database copy leaked together with the key, or the key itself leaked: rotate. Put the new key in `.env`, deploy, then clear the factors so nobody is stuck with an unreadable one, and end the sessions:

  ```bash
  $C exec -T db sh -c 'psql -X -p "$PGPORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "DELETE FROM mfa_recovery_codes; DELETE FROM user_mfa; UPDATE users SET mfa_grace_until = NULL; DELETE FROM sessions"'
  ```

  Master and managers then have the grace period (`MFA_GRACE_DAYS`) to enroll again. Tell them first.
- Never lose the key: keep a copy in the team password manager, apart from the backups.

## After any rotation

Check `$C ps` (all `healthy`), `GET /health`, a login, and that no secret appears in `$C logs --tail 200` (it must not: spec SEG-17).
