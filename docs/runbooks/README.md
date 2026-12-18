# Runbooks (spec OP-09)

Step-by-step procedures for the people who run the system. Each one says when to use it, what to check first, the commands, and how to know it worked.

| Situation | Runbook |
| --- | --- |
| Restore a backup, or rehearse the restore (monthly) | [restore.md](restore.md) |
| Rotate a secret (database, SMTP, webhook, MFA key, session) | [secret-rotation.md](secret-rotation.md) |
| Change the SMTP provider or its password | [change-smtp.md](change-smtp.md) |
| A person did not get the invitation, or it expired | [resend-invitations.md](resend-invitations.md) |
| E-mails or webhooks are stuck in the outbox | [reprocess-outbox.md](reprocess-outbox.md) |
| The disk is almost full or full | [disk-full.md](disk-full.md) |
| A person lost their authenticator and recovery codes | [mfa-reset.md](mfa-reset.md) |
| Suspected breach or personal-data leak (LGPD) | [security-incident.md](security-incident.md) |
| A deploy or migration went wrong | [migration-rollback.md](migration-rollback.md) |
| Move from the pilot to the new system (one time) | [cutover.md](cutover.md) |

All commands run from the repository root on the server. In production the Compose files are named explicitly; the examples use a shell variable so they stay short:

```bash
export C="docker compose -f compose.yaml -f compose.prod.yaml"
```

Never run `docker compose down -v`, `docker volume rm` or `docker system prune` without a backup and a written decision: they delete the database and the files.

## What to watch (spec OP-03 to OP-05)

- `GET /health` must answer `200` (external monitor, every minute).
- `GET /api/v1/health/deep` (Limeira master session) shows the database, the outbox and the disk. Alarms: `outbox.alarm` (something undelivered for more than 30 minutes or a dead message) and `disk.alarm` (80% used).
- Metrics: the api listens on `METRICS_PORT` (default 38202) for `GET /metrics`. The port is never published; point Prometheus at `api:38202` from a container on the `data` network. Useful alerts:
  - `cde_disk_used_ratio > 0.8`
  - `cde_outbox_dead_messages > 0` or `cde_outbox_oldest_pending_seconds > 1800`
  - `cde_login_failures_recent > 30` (a spike of failed sign-ins)
  - `time() - cde_job_last_run_timestamp_seconds{job="..."} > 2 * <its period>`, and `cde_job_last_success == 0`
  - `rate(cde_http_request_duration_seconds_count{status_class="5xx"}[5m]) > 0`
- The backup heartbeat: set `BACKUP_HEARTBEAT_URL` so the monitor alerts when a backup did **not** run.
