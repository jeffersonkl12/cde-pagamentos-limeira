# CDE back-end

Back-end of the Limeira Engenharia CDE portal. Each top-level folder is a service that runs as its own Docker container; typical infrastructure containers (database, cache, broker) are declared in the root Compose files.

```text
.
├── api/                      # NestJS service (container "api")
│   ├── Dockerfile            # stages: dev, build, runtime
│   ├── docs/RULER.md         # rules for this service
│   └── src/ test/ ...
├── reader/                   # IFC viewer (static bundle, built with Docker, served by the api)
│   ├── Dockerfile            # stages: deps, build, dist (exports the bundle)
│   ├── docs/RULER.md         # rules for this module
│   └── src/ teste-portal/ ...
├── <future-service>/         # any stack: its own Dockerfile and docs/RULER.md
├── infra/<name>/             # config for off-the-shelf containers, only when needed
├── compose.yaml              # base definition (production-shaped)
├── compose.override.yaml     # local development, loaded automatically
├── compose.prod.yaml         # production: Traefik labels, limits
├── .env.example              # every variable used by Compose and the services
├── docs/
│   ├── RULER.md              # repository-wide rules for agents
│   ├── adr/                  # architecture decisions (start with 0001)
│   └── spec/                 # technical specification (requirements, business rules, API)
└── .claude/                  # Claude Code settings and project skills
```

## Documents

- Requirements and business rules: [`docs/spec/ESPECIFICACAO-TECNICA-BACKEND.md`](docs/spec/ESPECIFICACAO-TECNICA-BACKEND.md) (pt-BR, technology-agnostic).
- What is decided and what is still open: [`docs/adr/0001-technology.md`](docs/adr/0001-technology.md).
- Portuguese business terms and their English identifiers: [`docs/GLOSSARY.md`](docs/GLOSSARY.md).
- Rules agents must follow: [`docs/RULER.md`](docs/RULER.md) and [`api/docs/RULER.md`](api/docs/RULER.md).

## Requirements

- Docker with Compose v2 (`docker compose`).
- Node.js 24 and npm, only to run the `api` checks outside a container.

## Run locally

```bash
./scripts/init-env.sh       # creates .env with generated database passwords (never overwrites)
docker compose up --build   # db -> migrate (one-shot) -> api, with hot reload
curl http://127.0.0.1:38201/health
```

The API is published on `127.0.0.1:${API_HOST_PORT}` (default `38201`); the database is never published (use `docker compose exec db psql -p 54871 -U cde_migrator cde`). Stop with `docker compose down`. Do not add `-v` unless you want to delete the data volumes.

## IFC converter and reader (optional)

```bash
docker compose --profile ifc up -d converter   # converts IFC files to .frag in the background
```

To serve the IFC reader from the api, build it from the repository root and set `READER_DIR=/srv/reader` in `.env`; it is then available under `/leitor/`:

```bash
docker build --target dist --output infra/reader ./reader
```

The folder can be changed with `READER_DIST` (default `infra/reader`).

## Tests

```bash
docker compose --profile test run --rm test   # e2e tests against the real PostgreSQL (database cde_test)
```

Unit tests and lint run from `api/` (`npm test`, `npm run lint`) and need no database.

## Production

```bash
docker compose -f compose.yaml -f compose.prod.yaml up -d --build
```

`compose.prod.yaml` expects the external Docker network `proxy` and the Traefik already running on the VPS. It requires `DOMAIN`, `TRAEFIK_ENTRYPOINT` and `TRAEFIK_CERTRESOLVER` in `.env`.

### Backup, restore and deploy

```bash
./scripts/backup.sh                      # database + files, checksums, 14 days kept
./scripts/restore.sh backups/<folder>    # rehearsal into a scratch database (monthly); add --production to replace the live data
./scripts/deploy.sh                      # production: back up, build, migrate, start, check
```

Set `COMPOSE_CMD="docker compose -f compose.yaml -f compose.prod.yaml"` for the first two in production (`deploy.sh` does it by itself). The procedures for incidents (restore, secrets, SMTP, outbox, disk, lost authenticator, security incident, rollback) are in [`docs/runbooks/`](docs/runbooks/README.md). `.env` needs `MFA_KEY` in production (`./scripts/init-env.sh` generates one).

## Add a service

Create a new top-level folder with its own `Dockerfile` and `docs/RULER.md`, then add it to the Compose files. The checklist is in [`docs/RULER.md`](docs/RULER.md), section 4; in Claude Code, ask for it or run the `new-service` skill.
