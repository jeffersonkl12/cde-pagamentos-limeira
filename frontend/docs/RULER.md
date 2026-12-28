# RULER — Engineering Rules for the `frontend` service (Vue 3)

Mandatory rules for any AI agent (Claude, Cursor, Copilot, etc.) or developer working inside the `frontend/` folder.
Read this file before writing or changing code here.

This service is one container of a multi-container repository. Repository-wide rules (folder layout, Docker Compose, environment files, git) live in [`../docs/RULER.md`](../../docs/RULER.md) and win for anything outside `frontend/`. Paths in this file are relative to `frontend/`.

## 0. Core rules

1. **Simplicity and readability come first.** When rules conflict, the code that is easier to understand and maintain wins.
2. **Reuse before creating** (project code, installed libraries, components, tokens).
3. **Code in English, chat in Brazilian Portuguese (pt-BR).** Files, folders, variables, types, functions, comments, commits, documentation and technical error messages are in English. **Text shown to people** (labels, messages, empty states) is pt-BR product copy, and the page `lang` is `pt-BR`.
4. **Real TypeScript.** No `any`.
5. **Components only render.** Logic lives in composables and services.
6. **Before implementing, read [`LESSONS.md`](./LESSONS.md).** After solving a relevant problem, record it there (section 13).
7. **A task is only done when `bun run lint` and `bun run build` pass.**

When two rules conflict, the one higher in this list wins. Beyond this list:

1. Correctness and security (section 15)
2. Project conventions (this file)
3. Simplicity and readability
4. Reuse

## 1. Stack

| Area | Technology |
| --- | --- |
| Framework | Vue 3 (`<script setup lang="ts">`, Composition API) |
| Language | TypeScript (`strict`) |
| Build | Vite |
| Packages | **Bun** (`bun add`, `bun run`, `bunx`). Do not use npm, yarn or pnpm |
| Lint and formatting | Biome (section 14). Do not add ESLint or Prettier |
| HTTP | Axios, through the instance of `@boot/http.boot` |
| Smooth scroll | Lenis (`lenis/vue`) |
| Styling | Tailwind CSS v4 (no `tailwind.config.js`; tokens in `src/style.css`) |
| Base components | shadcn-vue (`new-york` style) on top of Reka UI |
| Global state | Pinia |
| Utilities | VueUse |
| Icons | `@lucide/vue` |
| Forms | vee-validate + `Field` components |
| Toast | `vue-sonner` |
| Charts / code / carousel / dates | Unovis, Shiki, Embla, `@internationalized/date` |
| Font | Arimo, self-hosted (`@fontsource-variable/arimo`) |
| Serving | nginx in the `runtime` image; Vite dev server in the `dev` image (section 16) |

The source of truth is `package.json`. `vue-router` is installed (`router/`, `boot/router.boot.ts`): do not build custom routing.

**Mock phase.** Only `services/auth.service.ts`, `services/pagination.service.ts`, `services/project-board.service.ts`, `services/project-view.service.ts`, `services/project-upload.service.ts` and `services/proposal-view.service.ts` talk to the api. Every other function in `services/` reads and writes the in-memory database of `services/mocks/` (relative dates, simulated latency), acting as the person the api signed in (`session.mock.ts`). The signatures follow the OpenAPI contract, so integrating means changing only the bodies of the service functions to call `http`; composables, sections and components stay as they are. Remove `services/mocks/` once nothing uses it.

## 2. Code principles

### Clean code

- Names that say the intent: `activeUsers`, not `data2`.
- Small functions with a single task.
- Early return instead of nested `if`.
- No magic numbers or strings: use `constants/`.
- A comment explains the **why**, never repeats what the code does.
- No dead, commented-out or "for later" code.

### Simple before clever

- Do not optimize without a measured problem. A small performance gain does not justify harder code.
- Do not create an abstraction, option or layer for a hypothetical scenario.

```ts
// Bad: clever and hard to read
const total = items.reduce((a, { p, q, off }) => (off ? a : a + p * q), 0)

// Good
const availableItems = items.filter((item) => !item.isOutOfStock)
const total = availableItems.reduce((sum, item) => sum + item.price * item.quantity, 0)
```

### No repetition

If the same **rule** appears again, extract it (function, composable or component). Pieces that only look alike but change for different reasons must not be merged by force.

### SOLID, applied to this project

| Principle | In practice |
| --- | --- |
| **S** — single responsibility | A component renders, a composable orchestrates, a service accesses data |
| **O** — open/closed | Extend with props, slots and variants instead of piling up `if` |
| **L** — substitution | Whoever implements an interface honors the whole contract |
| **I** — segregation | Small props and interfaces; do not pass a giant object to use one field |
| **D** — dependency inversion | Abstract behind an interface when there is (or will likely be) more than one implementation |

SOLID serves maintenance. **Do not create an interface, class or factory just to "comply with SOLID".** A simple function is the default choice.

## 3. Before writing code

Look in this order and stop at the first that solves it:

1. Does it already exist in the project? (`composables/`, `utils/`, `services/`, `components/`)
2. Does an installed library solve it? Check **VueUse** first (storage, events, debounce, media query, async state, clipboard, etc.).
3. Does combining installed libraries solve it?
4. Is there a solution in the Vue/Vite ecosystem? (official or well-established plugin)
5. Only then write your own code.

When unsure about an API, **check the official documentation**. Do not invent.

## 4. TypeScript

- **`any` is forbidden.**
- **`unknown` only at the boundary** (`catch` error, external data), followed immediately by a type check. Never propagate it through the code.
- Do not use `as`, `!`, `@ts-ignore` or `@ts-expect-error` to silence an error. Fix the type.
- Type props, emits, parameters and service returns. Let inference do the rest.
- `interface` for object shapes; `type` for unions and compositions.
- Import types with `import type`.
- **`enum`, `namespace` and parameter properties do not compile** (`erasableSyntaxOnly`). Use a union or an `as const` object:

```ts
export const USER_ROLE = { admin: 'admin', member: 'member' } as const
export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE]
```

## 5. Folder structure

```
src/
├── assets/         # images, fonts
├── boot/           # global libs setup (section 11)
├── components/     # reusable components, grouped by domain
│   ├── ui/         # shadcn-vue base components
│   └── user/       # domain components
├── composables/    # UI logic orchestration
├── constants/      # fixed values
├── layout/         # page shells (top bar, navigation, footer)
├── lib/            # shadcn-vue support (do not add domain code)
├── pages/          # screens: compose sections
├── router/         # routes
├── sections/       # page sections, grouped by page
├── services/       # API and business rules
├── stores/         # Pinia shared state
├── types/          # shared types (create when needed)
└── utils/          # pure, generic functions
```

`pages/` are the screens; `sections/` are the blocks that compose each screen.

- Each folder holds a single kind of responsibility.
- Create a subfolder per domain when files of different domains get mixed (`sections/user/`, `components/user/`).
- Avoid deep nesting: at most two levels below the main folder.
- Do not create an empty folder, or one with a single file, without a real expectation that it will grow. Exception: the per-domain folders in `components/` and `sections/`.

## 6. Names and suffixes

Every file tells its domain through the suffix.

| Type | File | Exports |
| --- | --- | --- |
| Page | `UserList.page.vue` | component |
| Section | `UserGrid.section.vue` | component |
| Layout | `AppDefault.layout.vue` | component |
| Component | `UserCard.component.vue` | component |
| Composable | `user-list.composable.ts` | `useUserList` |
| Service | `user.service.ts` | `fetchUsers`, ... |
| Store | `user.store.ts` | `useUserStore` |
| Types | `user.types.ts` | `User`, ... |
| Constants | `user.constants.ts` | `USER_ROLE`, ... |
| Utils | `date.utils.ts` | `formatDate`, ... |
| Routes | `user.routes.ts` | `userRoutes` |
| Boot | `pinia.boot.ts` | `bootPinia` |

- `.vue` files: `PascalCase.suffix.vue`. `.ts` files: `kebab-case.suffix.ts`.
- In `.vue`, the name before the suffix has **two or more words** (`UserList`, not `Users`), as the Vue style guide recommends.
- Exceptions: `index.ts`, `main.ts`, `App.vue`, `lib/utils.ts` and everything in `components/ui/` (follows the shadcn-vue pattern).
- Business terms come from the repository glossary, [`../docs/GLOSSARY.md`](../../docs/GLOSSARY.md): add a term there before using it in an identifier.

## 7. Imports and aliases

Use the folder alias. No parent paths (`../`) and no `@/`.

```ts
// Bad
import { fetchUsers } from '../../services/user.service'
import { fetchUsers } from '@/services/user.service'

// Good
import { fetchUsers } from '@services/user.service'
```

Configured: `@assets`, `@boot`, `@components`, `@composables`, `@constants`, `@layout`, `@lib`, `@pages`, `@router`, `@sections`, `@services`, `@stores`, `@typings`, `@utils`.

- Types live in `src/types/` and are imported through `@typings`. `@types/...` is reserved by TypeScript and breaks the build (error TS6137).
- A `./` import is acceptable between files of the same folder.
- Always with the file path: `@boot/index`, not `@boot`.
- `@/` stays configured because the code generated by shadcn-vue depends on it. Do not remove it.

**Aliases live only in `tsconfig.paths.json`.** TypeScript and Vite read them from there. To create a new alias, add one line to that file:

```jsonc
"@directives/*": ["./src/directives/*"]
```

## 8. Layers and responsibilities

```
page → section → component
          ↓
      composable → service / store / utils
```

| Layer | Does | Does not |
| --- | --- | --- |
| **Component** | Receives props, emits events, renders. May hold purely visual state (open/closed) | Call an API, service or store; contain business rules |
| **Section** (`sections/`) | Calls composables and wires data to components | Implement business rules |
| **Page** | Assembles the layout from sections | Have logic |
| **Composable** | Orchestrates service + store + utils and exposes state and actions to the UI | Handle markup; make requests directly |
| **Service** | API access and business rules in plain TypeScript | Import Vue, a store or a component |
| **Store** | Holds state shared between screens | Hold state used in a single place |
| **Utils** | Pure, generic functions | Know the domain or have side effects |

### Full example

```ts
// src/services/user.service.ts
import { http } from '@boot/http.boot'
import type { User } from '@typings/user.types'

export async function fetchUsers(): Promise<User[]> {
  const { data } = await http.get<User[]>('/users')
  return data
}
```

```ts
// src/composables/user-list.composable.ts
import { fetchUsers } from '@services/user.service'
import type { User } from '@typings/user.types'
import { useAsyncState } from '@vueuse/core'

export function useUserList() {
  const initialUsers: User[] = []
  const { state: users, isLoading, error } = useAsyncState(fetchUsers, initialUsers)

  return { users, isLoading, error }
}
```

```vue
<!-- src/components/user/UserCard.component.vue: dumb component -->
<script setup lang="ts">
import { Button } from '@components/ui/button'
import { Card, CardFooter, CardHeader, CardTitle } from '@components/ui/card'
import type { User } from '@typings/user.types'

defineProps<{ user: User }>()
const emit = defineEmits<{ select: [userId: string] }>()
</script>

<template>
  <Card>
    <CardHeader>
      <CardTitle>{{ user.name }}</CardTitle>
    </CardHeader>
    <CardFooter>
      <Button variant="outline" @click="emit('select', user.id)">View profile</Button>
    </CardFooter>
  </Card>
</template>
```

```vue
<!-- src/sections/user/UserGrid.section.vue: connects logic to UI -->
<script setup lang="ts">
import { Alert, AlertTitle } from '@components/ui/alert'
import { Skeleton } from '@components/ui/skeleton'
import UserCard from '@components/user/UserCard.component.vue'
import { useUserList } from '@composables/user-list.composable'

const { users, isLoading, error } = useUserList()

function openProfile(userId: string): void {
  window.location.assign(`/users/${userId}`) // replace with router.push once vue-router exists
}
</script>

<template>
  <Skeleton v-if="isLoading" class="h-32" />
  <Alert v-else-if="error" variant="destructive">
    <AlertTitle>Could not load users.</AlertTitle>
  </Alert>
  <section v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
    <UserCard v-for="user in users" :key="user.id" :user="user" @select="openProfile" />
  </section>
</template>
```

(The examples use English text to stay readable; real screens show pt-BR copy, rule 3.)

Every screen that loads data handles the **loading**, **error** and **empty** (`Empty`) states.

## 9. Components

Decision order when UI is needed:

1. Is there already a component in the project? Reuse it, adjusting through a prop, slot or variant.
2. Is it in `components/ui/`? Compose with it.
3. Is it in the shadcn-vue registry? `bunx --bun shadcn-vue@latest add <name>`.
4. It does not exist: create a domain component **built from the base components**.

Rules:

- **Never build a button, input, select, modal, etc. from scratch.** Use the shadcn-vue one and customize it.
- Compose small pieces. A large component with many boolean props must be split.
- For a new recurring look of a base component, add a **variant** (`cva`) instead of repeating classes.
- A new **base** component follows the shadcn-vue pattern: `components/ui/<name>/` with `Name.vue` and `index.ts`, using `cn()` and `cva`. Use the `shadcn-vue` skill.
- Avoid changing files in `components/ui/` without need: `add --overwrite` erases the change. When you do change one, record it in `LESSONS.md`.
- Forms: `FieldGroup` + `Field` with vee-validate. Do not use the legacy `Form` component.

## 10. Styling

### Tailwind always

- Components are styled **only with Tailwind**. No `<style>`, CSS or SCSS in a component.
- Plain CSS lives in `src/style.css`, only for tokens, themes and shared utilities.
- Conditional classes with `cn()`. Spacing between children with `gap-*` (not `space-x/y-*`). Width equal to height: `size-*`.

### Tokens, not loose values

- Before creating a token, check whether it already exists.
- Color, font, text size, weight, radius and shadow **always** by token. Semantic colors (`bg-primary`, `text-muted-foreground`), never `bg-blue-500` or hex.

```html
<!-- Bad -->
<h2 class="text-[23px] text-[#333] rounded-[7px]">
<!-- Good -->
<h2 class="title-sm text-foreground rounded-md">
```

A new color is declared in `:root`, in `.dark` and exposed in `@theme inline`.

### Typography

**Every title, subtitle and text uses the components of `@components/ui/typography`.** Do not build typography with loose `text-*` and `font-*`.

| Component | `size` (default in bold) | Default tag | Extra |
| --- | --- | --- | --- |
| `TypographyTitle` | `xl`, **`lg`**, `md`, `sm` | `h2` | |
| `TypographySubtitle` | `lg`, **`md`**, `sm` | `p` | secondary color |
| `TypographyText` | `lg`, **`md`**, `sm`, `caption` | `p` | `tone`: **`default`**, `muted`, `destructive` |

```vue
<TypographyTitle as="h1" size="xl">Dashboard</TypographyTitle>
<TypographyText size="sm" tone="muted">Updated today</TypographyText>
```

- `size` is the look; `as` is the semantics. Choose the tag by the page hierarchy (a single `h1`).
- To apply the same style to another element, use the utility: `title-lg`, `subtitle-md`, `body-sm`, `caption`.
- New style: create the `@utility` in `src/style.css` and the variant in `typography/index.ts`.

> **Do not use the `text-` prefix in these names.** `cn()` mistakes `text-title-sm` for a color and **silently removes it** when combined with `text-muted-foreground`.

### Units

- `1rem` is the browser's default (16px) at every width, as in the client's prototype (`../docs/MOCKUP-MAP.md`). Do not set `font-size` on `html` or `body`.
- Use the Tailwind scale for spacing (`p-4` = `1rem`).
- An arbitrary value only for spacing or a dimension with no equivalent in the scale, and **in `rem`**: `max-w-[45rem]`.
- **`px` is not used**, except in a custom breakpoint. The native border utilities (`border`) are accepted. The lint does not detect `px`: the responsibility is the author's.

### Responsiveness

- Every component is born responsive, **mobile-first**: base style for small screens, `sm:`, `md:`, `lg:`, `xl:` for larger ones.
- Prefer fluid widths (`w-full`, `max-w-*`, `flex`, `grid`) to fixed widths.

## 11. Global libraries (`boot/`)

Every library that applies to the whole project has its own file in `src/boot/`. `index.ts` defines the initialization order and `main.ts` only calls it.

| File | Library | Note |
| --- | --- | --- |
| `pinia.boot.ts` | Pinia | Vue plugin |
| `lenis.boot.ts` | Lenis | Vue plugin; `<VueLenis root>` lives in `App.vue` |
| `http.boot.ts` | Axios | exports `http`; base URL from `VITE_API_BASE_URL` (default `/api/v1`, same origin); sends the CSRF header on every request (section 15) |

To add a library that is a Vue plugin (e.g. the router):

```ts
// src/boot/router.boot.ts
export function bootRouter(app: App): void {
  app.use(router)
}

// src/boot/index.ts: add it to the list, respecting dependencies
const bootSteps = [bootPinia, bootLenis, bootRouter]
```

- Do not configure a global library in `main.ts`, a component or a composable.
- A library that is not a Vue plugin: the boot file creates and exports the configured instance; services import it from there. If the UI needs it, expose it with `app.provide` and a typed `InjectionKey`.
- A new environment variable: declare it in `src/env.d.ts`, in the repository's root `.env.example` and in the Compose files (the `build.args` of `compose.yaml`, and the `environment` of the development service). This service has no `.env.example` of its own. Never put a secret in a `VITE_*` variable: it goes to the browser.
- Authentication interceptors and global error handling go in `http.boot.ts`.

## 12. Design patterns

Use them when they solve a **real, current** problem, or a very likely growth.

| Pattern | Use when |
| --- | --- |
| **Facade** | Hiding a library or complex flow behind simple functions |
| **Adapter** | Converting an API format into the project's type |
| **Proxy** | Adding cache, logging or authentication without changing the caller |
| **Strategy** | An `if/switch` per type that grows with each new option |

```ts
// Strategy without classes: adding a method does not touch the caller
const shippingCost: Record<ShippingMethod, (weight: number) => number> = {
  standard: (weight) => weight * STANDARD_RATE,
  express: (weight) => weight * EXPRESS_RATE,
}
```

When in doubt, do not use the pattern.

## 13. Problem log (`LESSONS.md`)

**Read it before** implementing something related. **Record after** solving a problem that:

- cost an investigation, or
- may happen again, or
- came from unexpected behavior of a library, build or configuration.

Do not record a typo or an obvious fix. **Ask the developer before writing an entry** (repository rule); if the file cannot be edited, ask the developer to record it. Use the format defined in the file itself.

## 14. Biome

```bash
bun run lint       # check lint, formatting and import order
bun run lint:fix   # apply safe fixes
```

**The lint blocks:** `any`, `!`, `@ts-ignore`, `enum`, `@/` and `../`, raw Tailwind colors, arbitrary values outside spacing/layout, conflicting classes and layer violations (a component importing a service or store; a service importing Vue; a composable making a request).

**The lint does not block** (review it yourself): file suffix and folder, code in English, use of `as` and `unknown`, `px`, responsiveness and reuse.

- `components/ui/` and `lib/` stay outside Biome, so the shadcn-vue code remains comparable with the registry. Exception: `components/ui/typography/`, which is our own code. When creating a base component, add its folder to `files.includes` in `biome.json`.
- Do not use `// biome-ignore` to pass the lint. If an exception is legitimate, explain the reason in the comment itself.
- Files use **LF** line endings (`.gitattributes`, `.editorconfig`). Biome reports CRLF as a formatting error.

## 15. Integration with the api and security

The api is another container: talk to it only over HTTP, and never import or copy its code (repository rule).

- **Contract:** the OpenAPI of `/api/v1`, kept in `../api/docs/openapi.json` (read-only reference). Write the types in `src/types/` by hand from it. Do not guess endpoints, fields or error codes.
- **One origin:** the portal and the api share the domain (Traefik routes `/api/v1`, `/leitor` and `/health` to the api, everything else to this service; the Vite dev server does the same). Always call the api with a **relative** URL (`http.boot.ts` does). Never hard-code a host, never enable CORS.
- **CSRF (spec SEG-04):** every write needs the `X-CDE: 1` header and a matching `Origin`. `http.boot.ts` sets the header on every request. Do not remove it.
- **Session:** the api sets the `cde_session` cookie as `HttpOnly`. Never read, copy or store the session in JavaScript, `localStorage` or a store; keep only what the UI needs (who the user is, their profile).
- **Errors:** the api answers with a stable English `code` and a pt-BR `message`. Branch on `code`, show `message`. Handle `409 version_conflict` by reloading the record (S-02).
- **Escaping:** free text from the api (note titles, bodies, names) must be escaped (S-63). Vue does it for `{{ }}`; **never use `v-html`** with data from the api or from the user.
- **Content-Security-Policy:** the portal is served with a strict CSP (`nginx.conf`): scripts only from the same origin, no inline scripts, no external fonts, images, styles or APIs. Anything that needs another host is a change to `nginx.conf` and to the spec's decision D-15, so ask before adding a CDN, a font service or a third-party script.
- **Links the api sends:** the invitation e-mail links to `/definir-senha?token=…` (S-48): the portal must provide that route.

## 16. Container and delivery

One folder, one container. This service has a multi-stage `Dockerfile`:

| Stage | Use | What it holds |
| --- | --- | --- |
| `base`, `deps` | build cache | Bun, `bun install --frozen-lockfile` as the `bun` user |
| `dev` | development (`compose.override.yaml`) | the sources, `bun run dev --host 0.0.0.0`; the sources are bind-mounted and Vite proxies `/api` and `/leitor` to the `api` container |
| `build` | internal | `bun run build` (type check + Vite build) |
| `runtime` | production, and the base `compose.yaml` | nginx (unprivileged, non-root) with only the static bundle, `nginx.conf` and a `HEALTHCHECK` on `/healthz` |

- Port inside the container: **38301**. It appears in `Dockerfile`, `nginx.conf`, `vite.config.ts` and the Compose files; change them together.
- `runtime` runs on a read-only file system with `/tmp` as a tmpfs; `nginx.conf` already keeps every writable path in `/tmp`. Do not add a write path elsewhere.
- Changes to `package.json`, `bun.lock`, `vite.config.ts`, the tsconfig files or the `Dockerfile` need `docker compose build frontend` in development. Source changes are picked up by hot reload.
- Commit `bun.lock` and use `bun add` to change dependencies, never edit the lockfile by hand.
- Run the checks in a container when Bun is not installed on the machine:

```bash
docker compose run --rm --no-deps frontend bun run lint
docker compose run --rm --no-deps frontend bun run build
```

- `VITE_*` values are baked into the bundle at build time (a build argument in `compose.yaml`). Changing one means rebuilding the image.

## 17. Checklist before delivering

- [ ] I looked for existing code, component, token and library
- [ ] Code in English, with the right suffix and folder; user-facing text in pt-BR
- [ ] No `any` and no bypassed typing
- [ ] Logic outside the components
- [ ] Only Tailwind and tokens; responsive
- [ ] Imports through aliases
- [ ] No `v-html`, no external host, requests through `@boot/http.boot`
- [ ] `bun run lint` and `bun run build` pass
- [ ] If the `Dockerfile`, `nginx.conf` or Compose wiring changed: the repository checks (`../docs/RULER.md`, section 6) ran
- [ ] Relevant problems recorded in `LESSONS.md` (with the developer's approval)
