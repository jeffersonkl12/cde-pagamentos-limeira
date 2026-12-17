---
name: new-service
description: Add a new service (a new top-level folder that runs as its own Docker container, such as a worker, a Python service or another API) to this multi-container repository. Use when the user asks for a new module, service or container.
argument-hint: "[folder-name] [stack]"
---

# Add a new service

Follow `docs/RULER.md` section 4 and sections 1 to 3 of the same file. This skill is the working order.

1. **Confirm before creating anything:** folder name (`kebab-case`, named after its role), stack and framework, purpose, whether it must be reachable from outside (Traefik) or only from other containers, and which environment variables it needs. If the stack is new to the repository, get the user's explicit approval for it.
2. **Create the folder** at the repository root, using `api/` as the model:
   - `Dockerfile` (multi-stage; final stage `runtime` as a non-root user with a `HEALTHCHECK`; a `dev` stage for hot reload), `.dockerignore`
   - `README.md`
   - `CLAUDE.md` containing the same text as `api/CLAUDE.md` (it imports `@docs/RULER.md`)
   - `AGENTS.md` containing the same text as `api/AGENTS.md`
   - `docs/RULER.md`: rules for this stack (tech table, typing and style, folder layout, tests, definition of done, a "Container" section). Base it on `api/docs/RULER.md` where the stack allows, and adapt the rest.
   - `docs/LESSONS.md` with the empty template from `api/docs/LESSONS.md`
   - a health endpoint or command that the `HEALTHCHECK` can use
3. **Wire it into Compose** in `compose.yaml` (base, hardened like `api`), `compose.override.yaml` (development) and, if public, `compose.prod.yaml` (Traefik labels).
4. **Declare variables** in `.env.example` and pass them through the service's explicit `environment:` map.
5. **Register it** in the service registry table in `docs/RULER.md` and in the repository `README.md`.
6. **Verify** with the checks in `docs/RULER.md` section 6, plus the new service's own checks. Report anything that failed or was skipped.

Do not commit. Do not choose a database or other infrastructure container without asking.
