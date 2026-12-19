# ADR 0003 — The front end as a service of this repository

- **Status:** accepted
- **Date:** 2026-12-19
- **Context:** the spec leaves the front end to a separate project (ADR-05: "the new front end is delivered as static files and consumes the API; how to serve them is a decision of the front-end project", section 8.1) and recommends splitting the HTML from its scripts so a strict CSP is possible (SEG-05, D-15). The product owner asked for the front end to live in this repository, with one git history, and to follow the same layout as the `api`.

## Decision

| Area | Choice | Notes |
| --- | --- | --- |
| Location | Top-level folder `frontend/`, one Compose service of the same name | Self-contained like every service: its own `Dockerfile`, `docs/RULER.md`, `docs/LESSONS.md`. The repository has a single git; the folder has no git of its own. |
| Stack | Vue 3, TypeScript, Vite, Tailwind CSS v4, shadcn-vue, Pinia, VueUse, Axios, Lenis, Biome; **Bun** as package manager | Chosen by the product owner. Its rules are `frontend/docs/RULER.md`: written in English and extended with the integration and container sections. |
| Delivery | Static bundle served by **nginx** (`nginxinc/nginx-unprivileged`), non-root, read-only file system, port **38301** | No application code runs in production. A Node server would add attack surface for no benefit. |
| Origin | **One domain, one origin.** Traefik sends `/api/v1`, `/leitor` and `/health` to the `api` (priority 100) and every other path to `frontend` (priority 1) | The session cookie is `HttpOnly` + `SameSite=Lax` and the CSRF check compares `Origin` with `PUBLIC_URL` (SEG-04): a same-origin portal needs no CORS, no cookie tricks and no second certificate. `PUBLIC_URL` is therefore the portal's address. |
| Development | Vite dev server (`dev` image target) with hot reload; it proxies `/api` and `/leitor` to the `api` container | Same one-origin behavior as production. |
| Security headers | Strict CSP in `nginx.conf`: scripts and fonts only from the same origin, no inline script, `connect-src 'self'`; `style-src` keeps `'unsafe-inline'` for the inline styles of Vue and Reka UI | Partly closes D-15 (HTML and scripts are separate files). HSTS stays at Traefik (SEG-05). The font is self-hosted for this reason. |
| Contract | `api/docs/openapi.json`, read as a reference; types written by hand in `frontend/src/types` | No code is shared between services. |

## Consequences

- The `api` router in `compose.prod.yaml` no longer matches the whole domain, only its three path prefixes. A new public path of the `api` outside `/api/v1`, `/leitor` and `/health` must be added to that rule, or the portal will answer it.
- The portal must provide the routes the API links to, such as `/definir-senha` (S-48).
- In development the `api`, `worker` and `converter` use the front end's address as `PUBLIC_URL`.
- Anything that needs another host (a CDN, a font service, a map, the CNPJ lookup of SEG-05) is a deliberate change to `nginx.conf`, not a quiet import.
- `frontend/` keeps its own formatter (Biome) and package manager; the `api` keeps ESLint, Prettier and npm. Mixing them is not allowed in either direction.
