# RULER — Repository Rules for AI Agents

Mandatory rules for any AI agent (Claude, Cursor, Copilot, etc.) working on this repository.
This is a multi-container repository (back end and front end): **each top-level folder is one container**. This file covers what is shared by all of them (layout, Docker Compose, environment, git). Rules for the code inside a service live in that service's own `docs/RULER.md`.

## 0. Core rules

- **Chat with the user in Brazilian Portuguese (pt-BR).**
- **Everything else is in English:** code, file and folder names, comments, logs, error messages, tests, commit messages and documentation.
- Read this file in full before any task. **Before reading or changing anything inside a service folder** (for example `api/`), read that folder's `docs/RULER.md` as well. It is the single source of rules for that service and wins inside its folder.
- Check `docs/LESSONS.md` (and the service's own `docs/LESSONS.md`) before implementing, so known problems are not repeated.
- Follow the existing architecture. If a rule does not fit the task, say so and ask. Do not silently deviate.
- When unsure about the syntax or behavior of a tool (Docker, Compose, Traefik, a library), check its official documentation. Do not guess.
- Never read, print or copy the contents of `.env` files or any secret.
- Never commit, push or open pull requests unless the user asks.

When two rules conflict, the one higher in this list wins:

1. Correctness and security
2. This file, for layout, Compose, environment and git
3. The service's `docs/RULER.md`, for code inside that service
4. Simplicity and readability
5. Extensibility

## 1. Architecture: one folder, one container

| Kind | Where | What it is |
| --- | --- | --- |
| Service | `<name>/` at the repository root | Our own code plus a `Dockerfile`. Any language or framework. Becomes one Compose service with the same name. |
| Infrastructure container | `compose.yaml` only (config files under `infra/<name>/` when needed) | Off-the-shelf image: database, cache, broker, proxy. No code of ours. |
| Repository-level | `docs/`, `.claude/`, `.github/`, root `compose*.yaml`, `.env.example` | Rules, agent configuration, orchestration. |

Rules:

- A service folder is **self-contained**. Its Docker build context is the folder itself, so nothing outside it is available at build time. Never import, copy or read code from a sibling folder.
- Services talk to each other **over the network**, using Compose service names as hostnames (`http://api:38201`). No shared source files, no shared volumes used to exchange data, no shared libraries. If a contract must be shared, propose a `contracts/` folder and ask first.
- Each service owns its toolchain: dependencies, lockfile, lint, tests, `Dockerfile`, `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/RULER.md` and `docs/LESSONS.md`. Do not add service dependencies at the repository root (there is no root `package.json`, `requirements.txt`, etc.).
- A new language or framework for a service needs the user's approval and its own `docs/RULER.md`.
- Only the service that owns a piece of data changes its schema.

### Service registry

Keep this table up to date when a service is added or removed.

| Folder | Stack | Role | Port inside the container |
| --- | --- | --- | --- |
| `api` | NestJS 11, Node 24, TypeScript | HTTP API | `38201` |
| `frontend` | Vue 3, Vite 8, TypeScript, Bun, nginx | The portal: a single-page app served as static files. Same origin as the `api`: Traefik sends `/api/v1`, `/leitor` and `/health` to the `api` and everything else here | `38301` |
| `reader` (build only) | Vite 7, TypeScript, That Open Engine | IFC viewer, static bundle served by `api` under `/leitor/`; exported with `docker build --target dist` | none |
| `db` (infrastructure) | PostgreSQL 17 | Relational database, `internal` data network only | `54871` |
| `migrate` (one-shot) | same image as `api` | Applies migrations with the DDL role, then exits | none |
| `worker` | same image as `api` | Scheduled jobs and delivery of the outbox, no HTTP | none |
| `converter` (profile `ifc`) | same image as `api` | Converts IFC models to `.frag`, own memory limit, `data` network only | none |

## 2. Docker Compose

Three files at the repository root:

| File | Purpose | How it is used |
| --- | --- | --- |
| `compose.yaml` | Base definition, shaped like production | Always loaded |
| `compose.override.yaml` | Local development: dev image target, hot reload, ports on `127.0.0.1` | Loaded automatically by a plain `docker compose ...` |
| `compose.prod.yaml` | Production: Traefik labels, `proxy` network, resource limits | Explicitly: `docker compose -f compose.yaml -f compose.prod.yaml ...` |

Rules:

- One Compose service per service folder, with the same name. `build.context` is `./<folder>`, and the `Dockerfile` lives inside that folder.
- Dockerfiles are multi-stage. The final stage (`runtime`) runs as a **non-root user**, contains no dev dependencies or source files, and declares a `HEALTHCHECK`.
- Pin image versions: a Node/Python/etc. major version for base images, an exact major.minor for infrastructure images. Never `latest`.
- No `container_name` (it blocks replicas and collides across projects). No top-level `version:` key.
- `compose.yaml` publishes **no ports**. The development override publishes ports bound to `127.0.0.1` only. In production, services are exposed only through the reverse proxy, with labels in `compose.prod.yaml`. Databases, caches and brokers are never published and never join the `proxy` network.
- Networks: `internal` for service-to-service traffic; the external `proxy` network only for services behind Traefik, declared only in `compose.prod.yaml`.
- Hardening in the base file: `read_only: true` with a `tmpfs` for `/tmp`, `cap_drop: [ALL]`, `no-new-privileges`. The development override may relax `read_only` when it needs to.
- Use `depends_on` with `condition: service_healthy` for dependencies that have a healthcheck.
- Persistent data lives in **named volumes** declared in `compose.yaml`. Never run `docker compose down -v`, `docker volume rm` or `docker system prune` without the user's explicit approval for that action.
- A service receives variables only through an explicit `environment:` map that references `${VAR}`. Do not pass the whole `.env` with `env_file`.

## 3. Environment and secrets

- `.env` at the repository root is gitignored and feeds Compose interpolation. **`.env.example` is committed and lists every variable used by any Compose file or service**, with a safe default or empty placeholder and a short comment.
- Adding, renaming or removing a variable means updating `.env.example`, the Compose `environment:` map and the service's code in the same change.
- Variables required only in production use `${VAR:?message}` so a missing value fails fast.
- No secrets in Dockerfiles, Compose files, images, logs, tests or documentation.

## 4. Adding a service

Use the `new-service` project skill, or follow this checklist:

1. Confirm with the user: folder name (`kebab-case`, named after its role, such as `worker`), stack and purpose.
2. Create the folder with a `Dockerfile` (multi-stage, see section 2), `.dockerignore`, `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/RULER.md` and `docs/LESSONS.md`. Use `api/` as the model: its `CLAUDE.md` imports `@docs/RULER.md` and its `AGENTS.md` points to it.
3. Write the service's `docs/RULER.md` for its stack (tech table, typing and style rules, folder layout, tests, definition of done, container section). A service without a RULER is not allowed.
4. Add the Compose service to `compose.yaml`, plus the development override and, if it is public, the Traefik labels in `compose.prod.yaml`.
5. Add its variables to `.env.example`.
6. Add it to the service registry in section 1 and to the repository `README.md`.
7. Run the checks in section 6.

## 5. Infrastructure containers

- Do not choose a database, cache or broker on your own. Propose options with trade-offs and ask. Once chosen, record the decision in `docs/adr/`. PostgreSQL is decided (ADR 0002).
- Define it in `compose.yaml` with a pinned image, a named volume, a healthcheck, the `internal` network only, and credentials taken from `.env`. Mount config files from `infra/<name>/` read-only.
- Backups and restores are part of adding a data container: describe them in its ADR.

## 6. Definition of done (repository level)

Run from the repository root:

```bash
docker compose config -q                      # development (base + override)
DOMAIN=x TRAEFIK_ENTRYPOINT=x TRAEFIK_CERTRESOLVER=x \
  docker compose -f compose.yaml -f compose.prod.yaml config -q   # production, dummy values
docker compose build
docker compose up -d --wait                   # waits for every healthcheck
docker compose ps                             # every service must be healthy
docker compose down                           # stop what you started; never with -v
```

Then run the checks listed in the `docs/RULER.md` of each service you changed. If something fails or was skipped, report it. Never claim success without running the checks.

## 7. Git

- Commit only when asked. Commit messages are in English, in the Conventional Commits style, with the folder as scope: `feat(api): add health endpoint`, `chore(compose): pin postgres image`.
- One logical change per commit. Do not mix service code with infrastructure changes.

## 8. Agent configuration

- **Rules live only in `RULER.md` files.** `CLAUDE.md`, `AGENTS.md` and `.github/copilot-instructions.md` just point to them. Do not copy rules into those files.
- This repository's root `CLAUDE.md` imports this file. A service's `CLAUDE.md` imports its own `docs/RULER.md`; Claude Code loads it when a file inside that folder is first opened, which is why section 0 asks you to read it before working there.
- A rule that applies to every service goes in this file. A rule for one service goes in that service's `docs/RULER.md`.
- `.claude/settings.json` holds the shared permissions. Change it only with the user's approval, and never weaken its deny rules. `.claude/settings.local.json` and `CLAUDE.local.md` are personal and gitignored.
- `.claude/skills/` holds project skills.

## 9. Lessons learned

When you find a significant bug or error (wrong behavior, data or security risk, build or runtime failure, or a non-obvious cause), **ask the user whether to record it**. Cross-service and infrastructure lessons go in `docs/LESSONS.md`; lessons about one service go in that service's `docs/LESSONS.md`. Do not write without approval. Use the entry template at the top of the file.

## 10. Project context (CDE back end and front end)

This repository holds the back end (`api` and its workers) and the front end (`frontend`) of the Limeira Engenharia CDE portal (client area, proposals, contracts, projects, files). The `frontend` has its own stack and rules in `frontend/docs/RULER.md` (ADR 0003).

- **Requirements:** `docs/spec/ESPECIFICACAO-TECNICA-BACKEND.md` (pt-BR). Before implementing a domain feature, read the sections it covers (functional requirements, business rules `RN-*`, data model, API contract). Do not invent business rules: when the spec is silent, apply its default, record the assumption in `docs/SUPOSICOES.md`, and ask when it matters.
- **Pilot (read-only reference):** the existing implementation is in `../cde-backend/` (outside this repository). Use it to understand current behavior; never copy code from it, and never edit it.
- **Decisions:** `docs/adr/`. Read `docs/adr/0001-technology.md` first; it lists what is decided and what is still open.
- **Naming:** identifiers, database, API paths and environment variables are in English. Business terms come from `docs/GLOSSARY.md`; add a term there before using it in code. The spec's Portuguese names are illustrative.
- **Build order:** follow the phases in section 16 of the spec. Phase 0 (foundation) comes first.
- **Open decisions block work.** Technology choices are in ADR 0001 and 0002; the remaining decisions `D-nn` of the spec section 17 are open until answered. When a phase needs one, use the spec default, record it in `docs/SUPOSICOES.md`, and ask.
