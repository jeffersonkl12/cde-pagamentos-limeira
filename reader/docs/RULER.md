# RULER — Engineering Rules for the `reader` service (IFC viewer)

Mandatory rules for any AI agent working inside the `reader/` folder. Read this file before writing or changing code here.

`reader` is one module of a multi-container repository. Repository-wide rules (layout, Docker Compose, environment, git) live in [`../docs/RULER.md`](../docs/RULER.md) and win outside `reader/`. Paths in this file are relative to `reader/`.

## 0. Core rules

- **Chat with the user in Brazilian Portuguese (pt-BR).**
- Everything else is in English: new code, comments, file names, commit messages and documentation. Two things stay in Portuguese, on purpose:
  - the **user interface texts** (the product is pt-BR);
  - the **identifiers and comments that came with the pilot code** (`src/*.ts`). Do not rename them in unrelated changes; translate a piece when you rewrite it. The names of the `postMessage` messages and fields (`pronto`, `abrir`, `criar-nota`, `dados`, `url`, ...) are a contract with the portal and **never** change without changing the portal in the same release.
- Check `docs/LESSONS.md` before implementing.
- When unsure about a library API (That Open Engine, web-ifc, three.js, Vite), check its official documentation. Do not guess.

## 1. What this module is

A static single-page app (no server of its own) that shows IFC and `.frag` models in the browser, with BCF notes. It is **not** a long-running container: the `api` serves the build under `/leitor/` (spec INF-14, Annex 18.7), inside an iframe of the portal opened with `?portal=1`.

| Area | Technology |
| --- | --- |
| Runtime (build only) | Node.js 24, npm |
| Language | TypeScript 5.9 (`strict`) |
| Bundler | Vite 7 |
| 3D / BIM | `@thatopen/components` 3.6, `@thatopen/components-front` 3.6, `@thatopen/fragments` 3.6, `web-ifc` 0.0.77, `three` 0.185 |

Versions are pinned on purpose (the `.frag` format and the wasm must match the converter in `api`: it uses the same `@thatopen/fragments` and `web-ifc`). Upgrade them together with `api/package.json` and re-test a conversion.

## 2. Contracts that must not break

- **Protocol with the portal:** only `window.postMessage`, messages tagged `{ cde: "leitor" }`, as described in the header of `src/portal.ts` and in spec Annex 18.7. In portal mode the reader **does not call the API** to read notes or models: the portal sends the data. The only network reads allowed are the files the portal points to by `url`, and only the two shapes accepted by `URL_ARQUIVO` in `src/portal.ts` (`/api/v1/files/<id>?ver=1` and `/api/v1/files/<id>/fragments`), same origin, with the portal session.
- **Message origin:** accept messages only from the window that opened the reader and from the allowed origin. Never loosen this check.
- **The `api` CSP applies** (`api/src/common/http/serve-reader.ts`): `script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self' blob:`, `connect-src 'self' blob: data:`, `frame-ancestors 'self'`. So: no inline `<script>`, no `eval`, no CDN, no external fonts or images, no remote wasm. Everything the app needs is in the bundle. If a change needs a looser CSP, that is a security decision: ask first.
- **No code shared with other folders.** The folder is self-contained (repository rule). Its only link to `api` is the HTTP contract above.
- **Coordinates** are the IFC ones with Y up, the same as the BCF notes, so a note opens in the same view in the portal viewer.

## 3. Code

- TypeScript `strict`. Same typing discipline as `api`: no `any`, no type assertions (`as T`) except `as const`, no non-null `!` on values, no `@ts-ignore`; `unknown` only at boundaries (`postMessage` data, parsed files) and narrowed immediately.
- Never trust a `postMessage` payload: validate its shape before use.
- Keep the files by responsibility (see the table in `README.md`): scene and models (`visualizador.ts`), notes (`notas.ts`), UI (`main.ts`), portal protocol (`portal.ts`). Do not put protocol handling in the UI file.
- Memory matters: models can be hundreds of MB. Do not keep extra copies of buffers; release models you close.
- New dependency: ask first, say what it solves, and check the bundle size impact.
- Tooling gap (known): there is no linter and no unit test runner here yet. Type checking is `tsc --noEmit` (part of the build). Adding ESLint and Vitest is an open improvement; propose it before relying on it.

## 4. Testing and definition of done

A task is done only when all of these were run, from the repository root:

```bash
docker build --target dist --output infra/reader ./reader   # tsc --noEmit + vite build must pass
```

If you changed anything that affects what opens, also test in a browser, with the api serving the build (`READER_DIR=/srv/reader`):

1. Open `/leitor/teste-portal/?modo=dados-frag`, `?modo=dados-ifc`; and `?modo=url-frag`, `?modo=url-ifc` after signing in to the api and typing a real file id (see `README.md`, "Testar sem o portal").
2. Confirm the model is drawn and the log shows `pronto` then `abrir`.

If something failed or was skipped (for example, no big model was available), say so. Never claim success without running the checks. Phase 7 acceptance ("opens a 500 MB model, stable") needs a real big IFC: it is **not** proven by the small test model.

`teste-portal/` is a test harness. It is never copied into the Docker image or the production bundle.

## 5. Container

- `Dockerfile` stages: `deps` (`npm ci`), `build` (`npm run build`) and `dist` (`FROM scratch`, only the bundle). There is no runtime stage and no Compose service: the bundle is exported to `infra/reader/` (ignored by git) and mounted read-only in `api` (`READER_DIST` -> `/srv/reader`).
- Keep `NODE_VERSION` equal to the one in `api/Dockerfile`.
- `.env` variables for serving the reader belong to `api` (`READER_DIR`, `READER_DIST`); this module reads none.

## 6. Lessons learned (`docs/LESSONS.md`)

When you find a significant bug or error (wrong behavior, security risk, build failure, non-obvious cause), ask the user whether to record it in `docs/LESSONS.md`. Do not write to it without approval.
