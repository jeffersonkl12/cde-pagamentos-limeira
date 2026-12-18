# SECURITY-CHECKLIST — SEG-01 to SEG-20 against the code

Status of each security requirement of the spec (section 13), where it lives and what proves it. "Open" means not done; nothing here is marked done without a test or a command that shows it. Updated in Phase 8.

| ID | Requirement | Status | Where / proof |
| --- | --- | --- | --- |
| SEG-01 | argon2id, 10+ characters with letters and digits, constant time, never logged | Done | `PasswordHasher` (19 MiB, 2 passes); `identity.e2e-spec.ts`; dummy hash on unknown accounts |
| SEG-02 | 256-bit opaque session, only SHA-256 stored, new session on sign-in and password change, all ended on reset/deactivation, 72 h | Done | `SessionService`; `identity.e2e-spec.ts`; fixation test in `security.e2e-spec.ts` |
| SEG-03 | Cookie `HttpOnly`, `Secure`, `SameSite=Lax`; `COOKIE_SECURE=false` refused in production | Done, one recommendation open | `environment.ts`; the `__Host-` prefix (recommended) is **not** used: the name is `cde_session` |
| SEG-04 | CSRF: `X-CDE: 1` and `Origin`/`Referer` on every write | Done | `csrf.middleware.ts`; `foundation.e2e-spec.ts` |
| SEG-05 | Headers, CSP | Done at the API; HSTS belongs to Traefik; the portal HTML's CSP is the front's (D-15, open) | `configure-app.ts`; `foundation.e2e-spec.ts`; S-62 |
| SEG-06 | Attempt limits by IP and e-mail, identical answers whether the account exists | Done (windowed limits, no fixed lockout) | `RateLimiter`; `identity.e2e-spec.ts`; `security.e2e-spec.ts`; S-03 |
| SEG-07 | Central deny-by-default authorization, per-object checks; sweep of all routes x profiles x another client's resource | Done | `PolicyCoverage` (startup); `security.e2e-spec.ts` sweeps every route of the OpenAPI document |
| SEG-08 | Strict input validation, unknown fields refused, no tag characters in names and codes | Done, one point for the front | DTOs with `whitelist`/`forbidNonWhitelisted` (422), `SafeText`; free text of notes is stored as written, the front must escape it (S-63) |
| SEG-09 | `events`, logs and similar tables append-only | Done | `append-only.ts` (trigger plus revoked privileges) in the migrations |
| SEG-10 | Secrets only in the environment; outbound webhook signed (HMAC-SHA256); rotation documented | Done | `environment.ts`, `WebhookSender`, `docs/runbooks/secret-rotation.md`. No inbound webhooks exist, so there is nothing to authenticate |
| SEG-11 | Upload allowlist, magic bytes, size, sanitized names, antivirus, zip without zip-slip | Done; ClamAV is optional (D-12, profile `scan`) | `UploadPolicy`, `files.e2e-spec.ts`, `scan.e2e-spec.ts`; BCF zip bomb in `security.e2e-spec.ts` |
| SEG-12 | Active content isolated, `Content-Disposition`, `nosniff` | Done | `FileDownloadService` (sandbox CSP); `files.e2e-spec.ts` |
| SEG-13 | Opaque storage keys; no path traversal in the reader | Done | `LocalFileStorage.pathOf`; `reader.e2e-spec.ts` |
| SEG-14 | Non-root, minimal image, locked dependencies, vulnerability scans in CI | Partly | `Dockerfile` (user `node`, `npm ci`); `npm audit --omit=dev` was clean at the end of Phase 8; **no CI exists**, so the scans are manual (S-66) |
| SEG-15 | Least-privilege database, separate migration role, DB port not published, encrypted backups | Partly | `infra/postgres/init/01-roles.sh`; the backup script does not encrypt (S-65): disk encryption and an encrypting off-site tool are the operator's |
| SEG-16 | MFA (TOTP) for Limeira master/managers, optional for the rest | Done | `domain/totp.ts` (RFC vectors), `MfaService`; `mfa.e2e-spec.ts`; S-59, S-60 |
| SEG-17 | No secrets in logs; IP and user agent only where needed | Done by construction, no automated scan | the logger takes no request bodies; dead outbox messages drop their token; `mfa.e2e-spec.ts` checks that audit rows hold no secret |
| SEG-18 | Trust `X-Forwarded-*` only from the configured proxy | Done | `TRUST_PROXY` (`*` and `true` refused at startup) |
| SEG-19 | Body limits per route (JSON 2 MB, lists 200, uploads only on file routes) | Done | `configure-app.ts`, `body-limits.spec.ts`, `foundation.e2e-spec.ts`, S-63 |
| SEG-20 | Security tests in CI: IDOR, CSRF, XSS, SQLi, upload abuse, zip bomb, enumeration, regression of the pilot's adversarial tests | Tests done; not in CI | `security.e2e-spec.ts` and the suites above run with `docker compose --profile test run --rm test`. The pilot's `adversarial.py` was not ported one by one; the checks it makes (IDOR, CSRF, enumeration, injection, uploads) are covered by these tests. A third-party pentest and a load test are open (S-66) |

## What is still open

1. CI (GitHub Actions) running lint, tests, `npm audit`, an image scan and the nightly restore.
2. A third-party pentest and a load test with 500 MB uploads and many readers.
3. The `__Host-` cookie prefix, and the front-end part of SEG-05 (D-15) and of the free-text escaping.
4. Encrypted backups produced by the project itself (today: disk encryption plus restic or borg off-site).
5. Measuring the memory of the IFC converter with a real 500 MB model.
