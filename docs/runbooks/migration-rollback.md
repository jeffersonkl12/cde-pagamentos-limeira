# A deploy or migration went wrong (spec RNF-10, SEG-15)

Migrations are versioned classes run by the one-shot `migrate` service with the DDL role, **before** the api starts; the application role has no DDL. They are written to stay compatible with the previous version of the code (add first, remove in a later release), so going back one release does not need the schema to go back.

`scripts/deploy.sh` takes a backup first. Keep that folder until the release is proven.

## The migration failed

`migrate` exits with an error, the new api never starts and the previous containers keep running. Nothing is half-applied unless the migration ran outside a transaction (PostgreSQL DDL is transactional, and each migration is one transaction).

1. `$C logs migrate` shows the failing migration and the SQL error.
2. Fix it in code, add a test, deploy again. Do not edit the table `migrations` by hand.

## The new code is wrong, the schema is fine

Go back to the previous release (the migrations already applied are compatible with it):

```bash
git checkout <previous tag or commit>
$C build && $C up -d --wait
```

## The migration damaged data

Restore ([restore.md](restore.md)) from the backup `deploy.sh` took. You lose what was written after it, so decide fast and say so.

## Running a migration's `down()` (last resort)

Each migration has a `down()` for development. In production it is not wired to a command on purpose; reverting data and schema by hand is riskier than restoring the backup. If you must, do it in a rehearsal copy first (`restore.sh` creates one).

## After

Record what happened; if the cause was non-obvious, ask whether to add it to `docs/LESSONS.md`.
