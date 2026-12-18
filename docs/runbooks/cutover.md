# Cutover from the pilot to the new system (spec 16.3)

One-time migration. The pilot stays in production until step 7; after step 7 there is **no rollback without losing data**, because nothing is copied back to the pilot.

> **Status: the plan is written, the tool is not.** `migrate-pilot` (spec 5.4, `T-MIG`) does not exist yet (assumption S-44). Steps 1, 5 and 6 are blocked until it is built and rehearsed on a real dump. Do not start the cutover before the gate below is complete.

## Gate: do not start until every line is true

| # | Condition | Who confirms |
| --- | --- | --- |
| 1 | Phases 0 to 8 are done and `main` is deployed to staging with green tests | Engineering |
| 2 | The **new front end** is approved in staging by the product owner | Product owner |
| 3 | `migrate-pilot` exists and `T-MIG-01` to `T-MIG-07` pass on `dados-demo.json` and on a real (anonymised) dump | Engineering |
| 4 | At least **two** rehearsals on a fresh dump had no unexplained difference, and the **total time** fits the window | Engineering |
| 5 | A restore rehearsal passed in the last 30 days ([restore.md](restore.md)) | Operations |
| 6 | The product owner and legal were told, and the retention periods and terms text are decided (D-13) | Product owner |
| 7 | `MFA_KEY`, the database passwords and the SMTP credentials exist in the production `.env` and have an off-server copy ([secret-rotation.md](secret-rotation.md)) | Operations |
| 8 | A named person decides "go / no go" at step 6 and is reachable during the window | Product owner |

## Open decisions to settle before the date

- **Passwords:** the pilot's argon2 hashes are reused only if the new verifier accepts them (checked in the rehearsal); otherwise every person gets an invitation. Decide which in advance and say so in the notice.
- **Limeira users and MFA:** Master and managers get the grace period (`MFA_GRACE_DAYS`) from their first sign-in; tell them to expect the setup screen.
- **New login URL:** if the address changes, put it in the notice (step 2).
- **Pilot e-mail jobs:** the pilot's cron (the 06:40 routine) must be off before the new `worker` starts, or people get duplicated notifications.

## Steps

### 1. Rehearse (at least twice, in staging)

For each rehearsal, with a **fresh** dump of the pilot:

1. Restore the dump into a scratch PostgreSQL and copy the pilot's files next to it.
2. Run `migrate-pilot --dry-run`, read the report, then run it for real. Run it a second time: the state must not change (idempotent).
3. Run `T-MIG-01` to `T-MIG-07`, the side-by-side report (`T-MIG-06`) for a sample of clients and projects per profile, and `npm run test:e2e` against the migrated data.
4. Write down the **elapsed time** of each stage. The window is that time plus the validation plus a margin.

Pass criterion: zero unexplained difference. Every item that did not migrate is in the report, none dropped silently.

### 2. Notify (at least 7 days before)

Tell clients and staff: date and time, how long it lasts, what changes (look, MFA for Limeira managers, new password or invitation), and the new URL if any. Keep a copy of what was sent.

### 3. Window

Outside business hours, preferably a weekend, away from the 06:40 routine.

### 4. Freeze the pilot and back it up

1. Turn the pilot's cron off. Put the pilot in **read-only** (block writes, keep reads).
2. Take a full backup of the pilot database and files, and copy it **off the VPS**. Restore it somewhere once to be sure it opens. This is the only way back, so do not skip the check.
3. Take a backup of the new system too, to have a clean point before the import:

```bash
export C="docker compose -f compose.yaml -f compose.prod.yaml"
bash scripts/backup.sh
```

### 5. Migrate

1. Make sure the new `api`, `worker` and `db` are up and **empty of real data** (`$C ps`, all healthy). Keep the `worker` stopped until step 7 so no e-mail goes out from half-migrated data: `$C stop worker`.
2. Run `migrate-pilot` (definitive run) and copy the files, keeping their UUIDs and storage keys.
3. Confirm the sequences continue from the highest value used in the pilot (`PED-`, `PROP-`, `ENV-`, `COB-`, project codes) and that no identifier is reused.
4. Save the report of items that did not migrate. The target is zero.

### 6. Validate, then decide go or no go

1. Counts per collection, financial totals in cents, SHA-256 and size of every file against the database.
2. `docker compose run --rm api node dist/cli/verify-integrity.js` on the copied files.
3. Side-by-side sample per profile (Limeira master, manager, staff, finance; client master, staff, finance): same visible items, same values, installments and dates.
4. Smoke test with one person of each profile: sign in, open a project, open a file, a note, a payment screen.
5. The named person signs the validation. **If it fails: stop. Give the pilot back its write access, turn its cron on, discard the new data (restore the pre-import backup of step 4) and reschedule.** Nothing of the new system is used.

### 7. Switch (point of no return)

1. Point `cde.limeira.eng.br` to the new system (the Traefik labels in `compose.prod.yaml`); keep the pilot reachable only on an internal address, read-only.
2. Start the worker: `$C start worker`.
3. Re-issue the pending invitations ([resend-invitations.md](resend-invitations.md)) and, if passwords were not migrated, invite everyone.
4. Check `GET /health` is `200` and `GET /api/v1/health/deep` is green (database, outbox, disk).

### 8. Observe for 72 hours

Watch the alerts in the [runbooks index](README.md) (outbox, disk, failed sign-ins, 5xx), the logs and the support channel. A high-severity incident follows [security-incident.md](security-incident.md) or [restore.md](restore.md). Write down every unexpected difference people report.

### 9. Close

Keep the pilot read-only for **30 days**, then archive it: an encrypted dump kept according to the retention in spec 12.2. Remove the pilot's labels from Traefik and stop its containers only after that.

## Risks and how they show up

| Risk | Sign | Answer |
| --- | --- | --- |
| Data differs | Report or side-by-side shows a difference | Step 6 no-go; fix the tool; rehearse again |
| Passwords or invitations | People cannot sign in | Re-send invitations; reset by invitation, never by hand |
| File links break | A document opens with a missing file | The file UUIDs must be kept (step 5); compare with the report |
| Two sets of jobs running | Duplicate e-mails | Pilot cron off at step 4, new worker on at step 7 only |
| Window too short | Step 5 takes longer than rehearsed | Stop before step 7 and go back as in step 6 |
