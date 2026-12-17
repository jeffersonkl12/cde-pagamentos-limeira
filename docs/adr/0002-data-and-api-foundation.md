# ADR 0002 — Database, data access and API foundation

- **Status:** accepted
- **Date:** 2026-12-16
- **Context:** closes open point 1 of ADR 0001 (spec D-16) and fixes the cross-cutting choices Phase 0 needs. The spec asks for a one-day proof of concept (section 2.2). The Phase 0 end-to-end tests are that proof: they run against the real database and cover the row-lock/sequence concurrency, role privileges and append-only enforcement. Partial unique indexes and 500 MB streaming are proven in the phases that first need them (3 and 4).

## Decision

| Area | Choice | Notes |
| --- | --- | --- |
| Database | PostgreSQL 17 (`postgres:17.6-alpine`) | Chosen by the product owner. Needed: row locking, partial unique indexes, `jsonb`, `citext`, advisory locks. |
| Data access | `@nestjs/typeorm` with `typeorm` 1.x and the `pg` driver | Chosen by the product owner. `synchronize` is off everywhere. Triggers, partial indexes, `CHECK` constraints and privileges are written as SQL inside migrations. |
| Migrations | Versioned classes in `api/src/database/migrations`, listed in `migration-list.ts`, run by the one-shot `migrate` service with the **migrator** role | The API connects with a role that has DML only (spec SEG-15). `pg_advisory_lock` serialises concurrent migration runs. |
| Validation | `class-validator` + `class-transformer` through a global `ValidationPipe` with `whitelist` and `forbidNonWhitelisted` | Unknown fields are rejected (spec 2.1 item 3). |
| Configuration | `@nestjs/config` with a validated `EnvironmentVariables` class | Fail-fast at startup; production refuses unsafe settings (spec INF-08). No `.env` file is read by code. |
| API contract | `@nestjs/swagger`; interactive docs only outside production | Snapshot in `api/docs/openapi.json` (from Phase 1). |
| Passwords | `argon2` (argon2id) | Parameters recorded in the ADR of the identity phase. |
| HTTP hardening | `helmet`, `cookie-parser`, custom CSRF middleware (`X-CDE: 1` + `Origin`) | JSON body limit 2 MB. |
| JSON fields | `camelCase`; database columns `snake_case` | |
| User-facing text | Stable English error `code` plus pt-BR `message` from one catalog (`api/src/common/errors/error-catalog.ts`) | Closes open point 2 of ADR 0001. |
| Ports | api **38201**, PostgreSQL **54871** (inside the containers) | Uncommon on purpose; nothing but the dev API port is published, and only on `127.0.0.1`. |

### Container topology

- `data` network: `internal: true` (no internet). `db`, `migrate` and `api` join it.
- `internal` network: `api` only, for outbound traffic later (SMTP, webhooks).
- `proxy` network: external, production only, `api` only, with a unique alias.
- Named volumes `<project>_db` and `<project>_files`.
- Roles are created once by `infra/postgres/init/01-roles.sh`: a migrator (owns the schema) and an app role (DML only). A separate `cde_test` database serves the e2e tests.

## Consequences

- The `api` RULER no longer forbids choosing these libraries; any further package still needs the user's approval.
- Entities use `!` definite assignment like DTOs (framework-populated).
- Appending to `events` and similar tables is enforced twice: revoked privileges and a trigger.
- A migration that has been applied anywhere is never edited; changes are new migrations (expand → migrate → contract, spec RNF-10).
