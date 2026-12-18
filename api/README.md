# api

NestJS service. It runs as a Docker container defined by the root `compose.yaml`; see the repository [README](../README.md) for how the containers fit together.

Engineering rules for this folder: [`docs/RULER.md`](docs/RULER.md).

## Run

Day to day, run it as a container from the repository root (hot reload, port from `API_HOST_PORT`):

```bash
docker compose up --build
```

The API needs PostgreSQL and a set of environment variables (see the root `.env.example`), so the Compose stack is the supported way to run it.

### First administrator

There is no public sign-up. Create the first Limeira master from the command line; it prints a single-use invitation token to open the "create password" page with:

```bash
docker compose run --rm api node dist/cli/create-master.js --name "Full Name" --email person@limeira.eng.br
```

Treat the output as a secret. Everyone else is invited from the portal.

## Checks

```bash
npm run lint
npm run build
npm test
npm run test:e2e   # needs the database: from the repository root, `docker compose --profile test run --rm test`
```

Regenerate the OpenAPI contract after changing any route or DTO (the file is versioned):

```bash
docker compose run --rm -T api node dist/cli/export-openapi.js > api/docs/openapi.json   # from the repository root
```

## Maintenance commands

The `worker` container runs the scheduled jobs and delivers the outbox (e-mail and n8n): outbox every 15 s, archiving and approval reminders at 06:40 São Paulo time, clean-up and orphan collection at night, integrity check on Sundays. The commands below do the same by hand (from the repository root):

```bash
docker compose run --rm api node dist/cli/collect-orphans.js    # removes pending files older than 24 h and stray physical files
docker compose run --rm api node dist/cli/verify-integrity.js   # re-hashes a sample of stored files
docker compose run --rm api node dist/cli/archive-expired.js    # archives projects 60 days after full delivery
docker compose --profile scan run --rm api node dist/cli/scan-files.js   # needs CLAMAV_ENABLED=true and the clamav service
```

```bash
docker compose run --rm api node dist/cli/reset-mfa.js --email person@limeira.eng.br   # a person lost the authenticator and the recovery codes (confirm who they are first)
```

## Endpoints

All routes live under `/api/v1` except the liveness probe. Writes need `X-CDE: 1` and a matching `Origin`. Errors use `{ "error": { "code", "rule?", "message", "details?" } }`. The full contract is in [`docs/openapi.json`](docs/openapi.json) (and `/docs` outside production).

| Method | Path | Who | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | public | Liveness probe used by the container healthcheck |
| `GET` | `/api/v1/health/deep` | Limeira master | Database round trip, the outbox (`pending`, `oldestMinutes`, `dead`, `alarm`) and the disk (`usedPercent`, `freeBytes`, `alarm` at 80%) |
| `POST` | `/api/v1/auth/mfa/verify` | public | Second step of a sign-in: `{challenge, code}` or `{challenge, recoveryCode}` |
| `POST` | `/api/v1/auth/mfa/setup`, `/confirm`, `/disable`, `/recovery-codes` | signed in | Set the second factor up (QR secret, then the first code, which answers the recovery codes), turn it off, new recovery codes |
| `GET` | `/api/v1/notices[?unread=true]`, `/api/v1/notices/unread-count` · `POST /api/v1/notices/{id}/read`, `/api/v1/notices/read-all` | any signed-in person | The bell: notices addressed to the person's profile or to them |
| `GET` | `/api/v1/projects/{id}/pendings` | who sees the project | Whose turn it is: what waits for the client and what waits for Limeira |
| `POST` | `/api/v1/auth/login` | public | Sign in; sets the `cde_session` cookie |
| `POST` | `/api/v1/auth/logout` | signed in | Ends the session on the server |
| `GET` | `/api/v1/auth/me` | signed in | The signed-in person |
| `POST` | `/api/v1/auth/password` | invitation token | Creates or resets a password; signs in |
| `POST` | `/api/v1/auth/forgot` | public | Always `200`; sends an invitation when the e-mail exists |
| `POST` | `/api/v1/users/{id}/invitation` | Limeira master, client master (own people) | Resends the invitation |
| `PATCH` | `/api/v1/me/preferences` | signed in | Own phone and notification preferences |
| `GET` `POST` | `/api/v1/clients` | Limeira master | Client companies |
| `GET` `PATCH` | `/api/v1/clients/{id}` | Limeira master | `PATCH` needs `If-Match: <version>` |
| `GET` `POST` | `/api/v1/staff` | Limeira master (`POST` also an authorized manager) | Limeira's people |
| `PATCH` | `/api/v1/staff/{id}` | Limeira master | |
| `GET` `POST` | `/api/v1/clients/{clientId}/people` | Limeira master, client master (`POST` also an authorized client manager) | People of a client |
| `PATCH` | `/api/v1/people/{id}` | Limeira master, client master | |
| `GET` `POST` `PATCH` | `/api/v1/designers`, `/api/v1/designers/{id}` | Limeira master | Designers (no account) |
| `GET` | `/api/v1/rules` | signed in | Deadlines and constants of the business rules |
| `GET` `POST` | `/api/v1/proposal-requests`, `/api/v1/proposal-requests/{id}` | `POST`: client master or finance; reads: those plus the Limeira master | Requests for a proposal (own client only) |
| `POST` | `/api/v1/proposal-requests/{id}/out-of-scope` | Limeira master | Answers a request without a proposal |
| `GET` `POST` | `/api/v1/proposals`, `/api/v1/proposals/{id}` | `POST`: Limeira master; reads: Limeira master, client master, client finance | Proposals; amounts are never shown to anyone else |
| `POST` | `/api/v1/proposals/{id}/approve` | client master | Approves with `{plan}`; the server computes the value and opens the contracting |
| `POST` | `/api/v1/proposals/{id}/request-adjustments` | client master | Moves the proposal to `revision` |
| `POST` | `/api/v1/proposals/{id}/revisions`, `/renew` | Limeira master | New version (R01…); renews an expired proposal |
| `PUT` | `/api/v1/proposals/{id}/do-not-pester` | Limeira master | Turns alerts on or off |
| `GET` | `/api/v1/proposals/{id}/contract` | Limeira master, client master, client finance | Stage, turn, signatories, installments, charges, receipts |
| `POST` | `/api/v1/proposals/{id}/contract/send`, `/resend`, `/signatories/{id}/confirm` | Limeira master | Sends the contract, sends a new version, records a signature |
| `POST` | `/api/v1/proposals/{id}/contract/request-change` | client master | Asks for a change instead of signing |
| `POST` | `/api/v1/proposals/{id}/contracting/cancel` | Limeira master | Cancels the contracting; reason required |
| `POST` | `/api/v1/proposals/{id}/installments/{n}/receipts` | client master or finance | Sends a payment receipt |
| `POST` | `/api/v1/proposals/{id}/installments/{n}/receipts/{receiptId}/confirm`, `/return`, `/installments/{n}/mark-paid` | Limeira master | Confirms or returns a receipt; records a payment |
| `POST` | `/api/v1/proposals/{id}/start-project` | Limeira master | Starts the project from a contracting at stage `start` (`code`, `startOn`, `weeks`, both coordinators) |
| `GET` | `/api/v1/projects/{id}/installments`, `/api/v1/finance/milestones[?status=&projectId=&clientId=]`, `/api/v1/finance/report[?clientId=&from=&to=]` | Limeira master, client master, client finance | Payment milestones of a project, the dashboard (due first, paged) and the totals by status, ageing, month and company |
| `POST` | `/api/v1/proposals/{id}/installments/{n}/charge` | Limeira master | New charge for an installment whose charge fell due unpaid |
| `GET` | `/api/v1/projects`, `/projects/{id}`, `/projects/{id}/schedule`, `/projects/{id}/log` | anyone who sees the project | Projects, timeline (planned × forecast × delay, pause) and log; the value only for Limeira master, client master and finance |
| `PUT` `DELETE` | `/api/v1/projects/{id}/coordination/limeira`, `/projects/{id}/assignments/{userId}` | Limeira master / client master | Changes the Limeira coordinator; assigns the client coordinator or viewers |
| `POST` | `/api/v1/projects/{id}/cancel` | Limeira master | Cancels and archives; reason required |
| `GET` | `/api/v1/projects/{id}/phases` | anyone who sees the project | State, deadline, revisions and sheet sets of each phase |
| `POST` | `/api/v1/projects/{id}/models/{phase}/revisions`, `/models/{phase}/publish-c`, `/phases/preliminary/publish` | Limeira master or project coordinator | Shares revision P, publishes C, publishes the preliminary study |
| `POST` | `/api/v1/projects/{id}/executive/sets`, `/executive/sets/{discipline}/publish-a2` | Limeira master or project coordinator | Sends a set of sheets (S3); releases A2 with the declaration |
| `POST` | `/api/v1/projects/{id}/phases/{phase}/approve`, `/request-adjustments` | client project coordinator | Irreversible approval (releases installments 2 and 3) or request for adjustments |
| `GET` `POST` | `/api/v1/projects/{id}/replannings`, `/replannings/{id}/decide`, `/replannings/{id}/acknowledge` | coordinator proposes; manager decides; client master or coordinator acknowledges | Replanning; the client sees only approved ones |
| `GET` `POST` | `/api/v1/projects/{id}/notes`, `/notes/{id}/replies`, `/address`, `/close` | project coordinators write; everyone who sees the project reads | Notes with `turn`, `actions` and `deadline` computed on the server |
| `POST` | `/api/v1/files` | Limeira master/staff, client master/coordinator/finance | Multipart upload (`purpose`, `projectId` or `proposalId`, then `file`); returns a `pending` file to link in a command |
| `GET` | `/api/v1/files/{id}[?ver=1]` | whoever sees what the file is linked to | Download with `Range`; `?ver=1` opens inline and is not counted |
| `GET` `POST` | `/api/v1/projects/{id}/documents`, `/documents/{code}/files`, `/documents/{code}/confer` | Limeira and client coordinators; everyone reads | Documents, new files or revisions, and Limeira's review of client documents |
| `GET` | `/api/v1/projects/{id}/set?disc=ARQ&rev=P02`, `/projects/{id}/folder` | anyone who sees the project | Streaming zip of a set of sheets or of the whole folder (with README and SHA-256 manifest) |
| `POST` | `/api/v1/projects/{id}/downloads` | anyone who sees the project | The browser confirms a whole download (`fileId`, `size`, `sha256`); the last one from the client archives the project |
| `POST` | `/api/v1/proposals/{id}/page` | Limeira master | Attaches the HTML proposal page (`fileId`) |
| `GET` `POST` | `/api/v1/projects/{id}/notes/bcf` | people who write notes | Exports the notes as BCF 2.1 / imports BCF 2.0, 2.1 or 3.0 (`fileId` of a `bcf` upload, `phase`, `sheetCode`) as notes with `origin` |
| `GET` | `/api/v1/files/{id}/conversion`, `/files/{id}/fragments` | whoever sees the IFC | State of the IFC to `.frag` conversion and the converted model (`ETag`, `If-None-Match`) |
| `POST` | `/api/v1/projects/{id}/models/{phase}/revisions/{code}/thumbnail` | Limeira coordinator | Links the picture the reader drew (`fileId` of a `thumbnail` upload) to a revision |
| `GET` | `/leitor/…` | public assets | The built IFC reader, when `READER_DIR` is set |

## E-mail, n8n and the worker

| Variable | Purpose |
| --- | --- |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | SMTP server. `SMTP_HOST` is required in production; without it e-mails wait in the outbox. `SMTP_PASSWORD` is required with `SMTP_USER`. |
| `N8N_WEBHOOK`, `N8N_SECRET` | Where audit events are posted; the body is signed with HMAC-SHA256 (`X-CDE-Assinatura`). The secret needs at least 16 characters. |
| `SIGNATURE_MODE`, `PAYMENT_MODE` | `manual` (default) or `simulated` (development and tests only; production refuses to start with it) |

In development the Compose override adds a Mailpit container: every e-mail the worker sends is readable at `http://127.0.0.1:38025`.

## IFC converter and reader

| Variable | Purpose |
| --- | --- |
| `READER_DIR` | Folder (inside the container) with the reader's build, served under `/leitor/`. Empty means not served. With Compose set `READER_DIR=/srv/reader` and build the reader with `docker build --target dist --output infra/reader ./reader` (or point `READER_DIST` to another folder with the build; default `infra/reader`). |
| `CONVERTER_MEM_LIMIT` | Production memory limit of the `converter` container (default `4g`). |

The `converter` container (Compose profile `ifc`) converts the IFC files linked to revisions into `.frag`, one at a time, from the `model_conversions` queue. Start it with `docker compose --profile ifc up -d converter`. Without it the models stay `pending` and the reader opens the IFC itself. Its tests need Node's `--experimental-vm-modules` (set in `npm run test:e2e`).

## Second factor and metrics (phase 8)

| Variable | Purpose |
| --- | --- |
| `MFA_KEY` | 32 random bytes in base64 (`openssl rand -base64 32`). Encrypts the TOTP secrets. **Required in production**; keep a copy outside the server and the backups. |
| `MFA_GRACE_DAYS` | Days a Limeira master or manager may sign in without a second factor (default 7). |
| `MFA_ISSUER` | Name shown next to the account in authenticator apps. |
| `METRICS_PORT` | Port of the internal-only `GET /metrics` (default 38202; empty turns it off). Never published: scrape it from the `data` network. |
| `LOG_MAX_SIZE`, `LOG_MAX_FILES` | Docker log rotation per service (root `.env`). |

With a second factor set up, `POST /auth/login` answers `200 {"mfaRequired": true, "challenge": "...", "expiresAt": "..."}` and sets no cookie; send the challenge and the six digits (or a recovery code) to `POST /auth/mfa/verify` to get the session. `GET /auth/me` has `mfa {enabled, mandatory, setupRequired, graceEndsAt}`. The rules are S-59 and S-60 in [`../docs/SUPOSICOES.md`](../docs/SUPOSICOES.md).
