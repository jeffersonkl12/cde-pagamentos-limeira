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

## Endpoints

All routes live under `/api/v1` except the liveness probe. Writes need `X-CDE: 1` and a matching `Origin`. Errors use `{ "error": { "code", "rule?", "message", "details?" } }`. The full contract is in [`docs/openapi.json`](docs/openapi.json) (and `/docs` outside production).

| Method | Path | Who | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | public | Liveness probe used by the container healthcheck |
| `GET` | `/api/v1/health/deep` | Limeira master | Includes a database round trip |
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
| `GET` | `/api/v1/projects`, `/projects/{id}`, `/projects/{id}/schedule`, `/projects/{id}/log` | anyone who sees the project | Projects, timeline (planned × forecast × delay, pause) and log; the value only for Limeira master, client master and finance |
| `PUT` `DELETE` | `/api/v1/projects/{id}/coordination/limeira`, `/projects/{id}/assignments/{userId}` | Limeira master / client master | Changes the Limeira coordinator; assigns the client coordinator or viewers |
| `POST` | `/api/v1/projects/{id}/cancel` | Limeira master | Cancels and archives; reason required |
| `GET` | `/api/v1/projects/{id}/phases` | anyone who sees the project | State, deadline, revisions and sheet sets of each phase |
| `POST` | `/api/v1/projects/{id}/models/{phase}/revisions`, `/models/{phase}/publish-c`, `/phases/preliminary/publish` | Limeira master or project coordinator | Shares revision P, publishes C, publishes the preliminary study |
| `POST` | `/api/v1/projects/{id}/executive/sets`, `/executive/sets/{discipline}/publish-a2` | Limeira master or project coordinator | Sends a set of sheets (S3); releases A2 with the declaration |
| `POST` | `/api/v1/projects/{id}/phases/{phase}/approve`, `/request-adjustments` | client project coordinator | Irreversible approval (releases installments 2 and 3) or request for adjustments |
| `GET` `POST` | `/api/v1/projects/{id}/replannings`, `/replannings/{id}/decide`, `/replannings/{id}/acknowledge` | coordinator proposes; manager decides; client master or coordinator acknowledges | Replanning; the client sees only approved ones |
| `GET` `POST` | `/api/v1/projects/{id}/notes`, `/notes/{id}/replies`, `/address`, `/close` | project coordinators write; everyone who sees the project reads | Notes with `turn`, `actions` and `deadline` computed on the server |
