# Security incident or personal-data leak (LGPD)

**When:** a credential or the server may be compromised, data may have been seen or taken by someone who should not have it, or a client reports someone else's data.

Stay calm, write down times, and change one thing at a time. Do not delete anything: logs, the database and the files are evidence.

## 1. First hour: contain

1. Tell the Limeira master and the person in charge of the company (the *controlador* under LGPD) now. Start a log: what, when, who, what was done, by whom.
2. Copy the evidence before changing it: `./scripts/backup.sh`, and `$C logs --since 48h > incident-logs.txt` (keep it off the server too).
3. End every session ([secret-rotation.md](secret-rotation.md), "End every session").
4. If an account is the entry point, deactivate the person in the system (their sessions end) and reset their password and second factor.
5. Rotate every secret that may have leaked, starting with the one involved ([secret-rotation.md](secret-rotation.md)). If the host itself is suspect, rebuild it from a clean image and restore ([restore.md](restore.md)); do not reuse its disk without a check.
6. If the cause is a vulnerable request, block it at the proxy (Traefik) while you fix the code.

## 2. Find out what happened

The audit trail is the table `events` (append-only: the application role cannot update or delete it). Useful queries (run with `$C exec -T db psql ...`):

- Sign-ins of one person: `SELECT occurred_at, type, ip FROM events WHERE user_id = '<id>' AND type IN ('login','login.failed','mfa.failed','mfa.recovery_used','mfa.reset') ORDER BY occurred_at DESC LIMIT 100`.
- Downloads and file access around a date: `SELECT occurred_at, user_id, entity_id FROM events WHERE type = 'file.downloaded' AND occurred_at > '<since>'`.
- What a client's data may have reached: `SELECT DISTINCT user_id FROM events WHERE client_id = '<client>' AND occurred_at > '<since>'`.

Application logs are JSON lines with `request_id`, route, status and duration, and never contain passwords, tokens or file contents.

## 3. Notify (LGPD, art. 48)

If personal data may have been exposed with relevant risk to the people involved, the *controlador* notifies the ANPD and the people affected **in a reasonable time** (ANPD guidance: three working days from knowing). Prepare, from the log: the nature of the data, who and how many were affected, the measures taken, the risks, and a contact. Legal decides the text and the deadline; this document does not replace advice.

## 4. After

Fix the cause, add a test that fails without the fix (`docs/RULER.md`), ask whether to record it in `docs/LESSONS.md`, review the rotation and monitoring, and write a short blameless post-mortem.
