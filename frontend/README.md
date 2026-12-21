# frontend

The portal of the Limeira Engenharia CDE (client area, proposals, contracts, projects, files). It is the `frontend` container of this repository: a Vue 3 single-page app, served as static files by nginx. It has no server code and no database; it talks to the [`api`](../api) over HTTP, on the same origin.

> **Mock phase.** Sign-in, sign-out, the session, the second factor, the password link and the profile preferences use the `api`. **Everything else is still fictitious**: the other services read an in-memory database (`src/services/mocks/`) that resets on reload, so a Limeira master or manager sees made-up records, while coordinators and client people see empty lists. Real 3D (IFC) and PDF viewers are placeholders for now.
>
> To sign in locally, create the first person with the command in [`api/README.md`](../api/README.md#first-administrator) and open `/definir-senha?token=…` with the token it prints.

Rules for anyone changing it: [`docs/RULER.md`](docs/RULER.md). Known problems: [`docs/LESSONS.md`](docs/LESSONS.md).

## Stack

Vue 3 · TypeScript · Vite · Vue Router · Tailwind CSS v4 · shadcn-vue (all components) · Pinia · VueUse · vee-validate · Unovis · Axios · Lenis · Biome. Package manager: **Bun**.

## Run it

Everything runs from the repository root, with Docker (see the root [`README.md`](../README.md)):

```bash
docker compose up --build   # db -> migrate -> api -> frontend, with hot reload
```

Open <http://127.0.0.1:38301>. The Vite dev server forwards `/api` and `/leitor` to the `api` container, so the browser sees one origin, as it will in production.

To work without Docker you need [Bun](https://bun.sh) and Node.js `^20.19.0` or `>=22.12.0`, and an api running on `http://127.0.0.1:38201` (set `API_PROXY_TARGET` for another address):

```bash
bun install
bun run dev
```

The api compares the `Origin` of every write with its `PUBLIC_URL` (CSRF check), so a locally started api needs `PUBLIC_URL=http://127.0.0.1:38301`.

## Commands

| Command | What it does |
| --- | --- |
| `bun run dev` | development server (port 38301) |
| `bun run build` | type check and production build |
| `bun run preview` | serves the build locally |
| `bun run lint` | checks lint, formatting and imports |
| `bun run lint:fix` | applies the safe fixes |

A task is only done when `bun run lint` and `bun run build` pass. Without Bun on the machine, run them in the container:

```bash
docker compose run --rm --no-deps frontend bun run lint
docker compose run --rm --no-deps frontend bun run build
```

## Structure

```
src/
├── assets/       # images, fonts
├── boot/         # global libs setup
├── components/   # reusable components (ui/ = base components)
├── composables/  # UI logic
├── constants/    # fixed values
├── layout/       # page shells
├── lib/          # shadcn-vue support
├── pages/        # screens
├── router/       # routes, guards by side and profile
├── sections/     # blocks that compose each screen
├── services/     # API and business rules (mocks/ = demo database)
├── stores/       # Pinia state
└── utils/        # pure functions
```

Flow: `page → section → component`, with the logic in `composable → service / store`.

Each folder has its alias (`@services`, `@components`, ...), defined in `tsconfig.paths.json`.

## Container

| File | Role |
| --- | --- |
| `Dockerfile` | stages `dev` (Vite, hot reload), `build` and `runtime` (nginx, non-root, read-only) |
| `nginx.conf` | serves the bundle, falls back to `index.html` for client-side routes, sets the security headers (strict CSP) and `/healthz` |
| `.dockerignore` | keeps `node_modules`, docs and agent files out of the build context |

In production Traefik sends `/api/v1`, `/leitor` and `/health` of the domain to the `api` and everything else to this container (`compose.prod.yaml`).

## Typography

```vue
<script setup lang="ts">
import { TypographySubtitle, TypographyText, TypographyTitle } from '@components/ui/typography'
</script>

<template>
  <TypographyTitle as="h1" size="xl">Title</TypographyTitle>
  <TypographySubtitle size="lg">Subtitle</TypographySubtitle>
  <TypographyText size="sm" tone="muted">Text</TypographyText>
</template>
```

| Component | Sizes | Equivalent utilities |
| --- | --- | --- |
| `TypographyTitle` | `xl` `lg` `md` `sm` | `title-*` |
| `TypographySubtitle` | `lg` `md` `sm` | `subtitle-*` |
| `TypographyText` | `lg` `md` `sm` `caption` | `body-*`, `caption` |

## Responsiveness

The root font grows with the screen, and everything in `rem` (text, spacing, button height) grows with it:

| Width | `1rem` |
| --- | --- |
| up to 1280px | 16px |
| 1920px | 18px |
| 2560px or more | 20px |

The base never goes below 16px to avoid iOS auto-zoom on inputs. On small screens, titles shrink by breakpoint.

## Dark theme

The dark tokens already exist and are enabled by the `dark` class on `html`. There is no toggle button yet; VueUse's `useDark` solves it when needed.

## Environment variables

| Variable | Use |
| --- | --- |
| `VITE_API_BASE_URL` | base URL of Axios; default `/api/v1` (same origin) |

`VITE_*` variables go to the browser: never put a secret in them. They are declared in the repository's root `.env.example`, not in this folder.

## shadcn-vue components

```bash
bunx --bun shadcn-vue@latest add <component>
```

Avoid `--overwrite`: it erases local changes, such as the `carousel` fix described in `docs/LESSONS.md`. The `shadcn-vue` agent skill lives in `.agents/skills/` (linked from `.claude/skills/`) and is pinned by `skills-lock.json`.
