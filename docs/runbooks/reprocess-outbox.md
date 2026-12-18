# Outbox stuck (e-mails, webhooks)

Every e-mail and webhook goes through the table `outbox` and is delivered by the `worker`. A message is retried up to 20 times with a growing delay and then marked dead (`dead_at`). Alarm (spec OP-05): a message undelivered for more than 30 minutes, or any dead one. See it in `GET /api/v1/health/deep` (`outbox`) or the metrics `cde_outbox_*`.

## 1. Find the cause

```bash
$C ps                                   # is the worker healthy?
$C logs --tail 100 worker               # delivery errors, one line each, no secrets
$C exec -T db sh -c 'psql -X -p "$PGPORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT id, kind, attempts, last_error, dead_at FROM outbox WHERE processed_at IS NULL ORDER BY id LIMIT 20"'
```

Usual causes: wrong SMTP or n8n settings ([change-smtp.md](change-smtp.md)), the provider is down, the worker is stopped. Fix the cause first; the messages not yet dead are retried by themselves.

## 2. Bring dead messages back

Only after the cause is fixed. Dead messages of kind `invitation.email` (it carries both invitations and password resets) have **no token any more**: do not re-queue them; resend through the system ([resend-invitations.md](resend-invitations.md)). The other kinds (`contract.email`, `project.email`, `n8n.event`) can be re-queued:

```bash
$C exec -T db sh -c 'psql -X -p "$PGPORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "UPDATE outbox SET dead_at = NULL, attempts = 0, available_at = now() WHERE dead_at IS NOT NULL AND processed_at IS NULL AND kind <> '"'"'invitation.email'"'"'"'
```

The worker picks them up within a minute. A new kind that carries a single-use token must be added to the exclusion.

## 3. Give up on one message

If a message must not be sent (wrong address, old news), mark it processed so the alarm clears:

```bash
$C exec -T db sh -c 'psql -X -p "$PGPORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "UPDATE outbox SET processed_at = now(), last_error = '"'"'discarded by an operator'"'"' WHERE id = 123"'
```

Replace `123`. Do not delete rows: the history is evidence.
