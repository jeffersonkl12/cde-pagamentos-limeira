# LESSONS — Known Problems of the `frontend` service

Relevant problems already found and how they were solved. Read this before implementing something related.

- Add an entry only after the developer approves it.
- Record significant problems and non-obvious causes, not typos.
- Newest entries go first. Update an existing entry instead of duplicating it.
- Write in English.
- Problems of the repository, Compose or other services live in the `docs/LESSONS.md` of the repository root or of that service.

## Entry template

```md
## Short title of the problem

- **Status:** Resolved | Pending
- **Description:** what happened and why.
- **Resolution:** what to do.
```

---

## The base components carry the look of the client's prototype

- **Status:** Resolved (reapply after an overwrite)
- **Description:** the portal copies the client's prototype (`../docs/MOCKUP-MAP.md`), so these files in `src/components/ui/` differ from the shadcn-vue registry. `shadcn-vue add --overwrite` erases the changes without a warning, and Biome does not check these folders. Several also lost their `dark:` classes (the portal has no dark mode switch).
  - `button`: every variant restyled; new variants `inverse` and `avatar` (top bar) and `nav` (area tabs); new size `nav`; taller sizes.
  - `badge`: small upper-case tag; new colors for `outline`, `brand` and `muted`.
  - `card` (`Card`, `CardHeader`, `CardContent`, `CardFooter`): almost square, no shadow, narrower padding on small screens.
  - `input`, `textarea`, `select` (`SelectTrigger`), `native-select`: white, taller, focus from the global outline instead of a ring.
  - `checkbox`, `label`: larger orange checkbox, bold label.
  - `dialog` (`DialogContent`, `DialogOverlay`), `popover`, `dropdown-menu`: radius, shadow, spacing and overlay color; the close button is larger and its screen-reader text is "Fechar".
  - `tabs`: segmented control.
  - `sonner`: dark toast.
- **Resolution:** after overwriting one of them, restore our version from git and bring in by hand only what the update needs. They depend on `button-text`, `chip-text` and `--shadow-float` from `src/style.css`.

## A `200` with the portal page was accepted as a signed-in user

- **Status:** Resolved
- **Description:** `nginx.conf` falls back to `index.html` for any unknown path. If an api path reaches the portal container (no proxy in front, or Traefik dropping the router of an unhealthy `api`), `GET /api/v1/auth/me` answers `200 text/html`. The auth service took the HTML as the current user, so the portal opened as signed in and failed with console errors. Every earlier test had an api behind the portal, so none showed it.
- **Resolution:** `toSignedInPerson` in `src/services/auth.service.ts` refuses anything that is not a person, and `nginx.conf` answers `404` on `/api`, `/leitor` and `/health`. Do not trust a `200` to mean the expected body; when a route is added to the api router in `compose.prod.yaml`, add it to that `location` too.

## The production image did not build: `nginx.conf` was in `.dockerignore`

- **Status:** Resolved
- **Description:** the `runtime` stage copies `nginx.conf`, but `.dockerignore` removed it from the build context (`"/nginx.conf": not found`). Development builds only the `dev` stage, so nothing failed there.
- **Resolution:** the line is gone from `.dockerignore`. After changing the `Dockerfile`, `.dockerignore` or `nginx.conf`, build the last stage too (`docker build ./frontend`) and run it; a working dev stack does not prove the production image builds.

## `structuredClone` fails on Vue reactive proxies (mock phase)

- **Status:** Resolved
- **Description:** form values from vee-validate (`values`, `defineField`) are reactive proxies. The mock services copied their input with `structuredClone`, which throws `DataCloneError` on a proxy, so submitting the proposal request wizard showed the generic error message while every other screen worked.
- **Resolution:** `clone()` in `src/services/mocks/clock.mock.ts` copies through JSON, which accepts proxies. Do not call `structuredClone` on data that came from a component or composable; when the mocks are replaced by the api, the problem disappears because Axios serializes to JSON as well.

## Windows checkouts turn the files into CRLF and Biome fails

- **Status:** Resolved
- **Description:** with `core.autocrlf=true` (the Git for Windows default) the working tree has CRLF line endings. `bun run lint` then reports a formatting error on almost every file, and the Docker build copies the CRLF files into the image.
- **Resolution:** `frontend/.gitattributes` sets `* text=auto eol=lf`, so every checkout uses LF. If files were checked out before the rule, re-checkout them (or convert them to LF) once.

## Google Fonts breaks the strict CSP and leaks the visitor's address

- **Status:** Resolved
- **Description:** the project first loaded its font (then Inter) from `fonts.googleapis.com`. The portal is served with `default-src 'self'` (`nginx.conf`), which blocks it, and allowing it would send every client's IP address to a third party.
- **Resolution:** the font (now Arimo) is self-hosted with `@fontsource-variable/arimo`; the font family is `"Arimo Variable"` in `src/style.css`. Do not add an external stylesheet, font or script: change the CSP deliberately instead (RULER section 15).

## Biome does not re-include a folder after ignoring the parent directory

- **Status:** Resolved
- **Description:** `"!src/components/ui"` followed by `"src/components/ui/typography/**"` kept ignoring the subfolder, without a warning.
- **Resolution:** use `"!src/components/ui/*"` and then `"src/components/ui/<name>"`. Check that the file count of `bun run lint` went up.

## Lenis scrolls the page behind modals

- **Status:** Resolved
- **Description:** Reka UI locks the scroll with `overflow: hidden` on `body`, but Lenis ignores the lock and scrolls the background while a dialog is open.
- **Resolution:** the `prevent` option in `src/boot/lenis.boot.ts`. Do not remove it; `allowNestedScroll` keeps the inner scroll of overlays.

## Biome flags as unused what only appears in the `<template>`

- **Status:** Resolved
- **Description:** without full Vue support, an autofix may delete component imports.
- **Resolution:** keep `html.experimentalFullSupportEnabled: true` in `biome.json`. Because it is experimental, review the diff after `lint:fix`.

## A Biome override replaces the `noRestrictedImports` options

- **Status:** Resolved
- **Description:** the block of each layer in `overrides` does not inherit the global patterns (`@/` and `../`).
- **Resolution:** when creating or changing an override, repeat the global patterns inside it.

## Build fails in `CarouselContent.vue` (TS6133)

- **Status:** Resolved
- **Description:** the shadcn-vue registry file uses `ref="carouselRef"` and `vue-tsc`, with `noUnusedLocals`, reports `carouselRef` as unused, which breaks `bun run build`.
- **Resolution:** replace it with a ref function. `shadcn-vue add --overwrite` undoes the fix: reapply it in that case.

```vue
<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'

const { carouselRef, orientation } = useCarousel()

function setCarouselRef(element: Element | ComponentPublicInstance | null): void {
  carouselRef.value = element instanceof HTMLElement ? element : undefined
}
</script>

<template>
  <div :ref="setCarouselRef">
</template>
```

## Vite demo CSS conflicts with the theme

- **Status:** Resolved
- **Description:** the starter styles beat the Tailwind classes, centered the text, mixed light and dark themes and kept the Inter font from being applied.
- **Resolution:** `src/style.css` keeps only tokens, base and typography. Dark mode depends on the `.dark` class on `html`; do not follow `prefers-color-scheme` in loose CSS.

## `cn()` removes typography tokens with the `text-` prefix

- **Status:** Resolved (naming rule)
- **Description:** `cn('text-title-sm', 'text-muted-foreground')` returns only `text-muted-foreground`, because the custom name is treated as a color.
- **Resolution:** create them with `@utility` and without the prefix (`title-sm`, `body-sm`).

## The `@types` alias breaks the build (TS6137)

- **Status:** Resolved (naming rule)
- **Description:** TypeScript reserves `@types/...` for declaration packages.
- **Resolution:** use the `@typings` alias for `src/types/`.

## `shadcn-vue add --all` does not install every dependency

- **Status:** Resolved
- **Description:** `chart` and `calendar` import packages that the CLI did not add to `package.json`.
- **Resolution:** `bun add @unovis/vue @unovis/ts @internationalized/date`. After adding components, run `bun run build`.

## Tailwind and the `@` alias missing in Vite

- **Status:** Resolved
- **Description:** `vite.config.ts` had neither the `@tailwindcss/vite` plugin nor the `@` alias; components were neither styled nor resolved.
- **Resolution:** register `tailwindcss()` in `plugins`. Aliases live in `tsconfig.paths.json`, read by Vite with `resolve.tsconfigPaths: true`; do not duplicate them in `resolve.alias`.
