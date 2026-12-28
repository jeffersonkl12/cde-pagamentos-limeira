# Handoff: rebuilding the portal from the client's v39 prototype

State on 2026-12-28. Written so that another session, on another computer, can continue the work without
the conversation that produced it.

## 1. Read this first

1. `CLAUDE.md` and `docs/RULER.md`, then the `docs/RULER.md` of the service you will touch.
2. `docs/MOCKUP-MAP.md`: the prototype described screen by screen, the gaps (section 12) and the status of each
   screen (section 14).
3. `docs/SUPOSICOES.md`, entries S-81 to S-87: where the portal differs from the prototype and why.
4. This file.

## 2. The problem

The client supplied an HTML prototype (v39) of the portal and said the front end that had been built drifted too
far from it, in flow and in business rules. The request:

- rebuild `frontend/` **the same as the prototype**: screens, colours, buttons, behaviour and business rules;
- consume this repository's api (the prototype is fully mocked, in memory);
- screens may be rebuilt from zero, keeping the base components;
- api routes may be added or changed when a screen needs it;
- keep the structure and rules of the front end.

The decision was to rebuild inside the existing `frontend/`, not to start a new project.

## 3. Setting up on another computer

```powershell
git clone https://github.com/jeffersonkl12/cde-pagamentos-limeira.git
```

```powershell
git -C cde-pagamentos-limeira switch feat/frontend-v39-visual-base
```

**The prototype is not in this repository.** Copy the folder `teste-modelo-v39` from the first computer
(`<Documents>\limeira-engenharia\teste-modelo-v39`). Without it the work cannot be compared. It holds:

| File | What it is |
| --- | --- |
| `area-do-cliente-39.html` | client area; the `L1234` references in the map are lines of this file |
| `area-interna-limeira-39.html` | the same file with `const AMBIENTE = "limeira"` |
| `leitor/` | the IFC reader as embedded in the prototype |
| `LEIA-ME.txt` | how to open it, and what changed in v39 |

To open it, serve the folder over HTTP (the reader does not work from `file://`), then visit
`http://localhost:8000/area-do-cliente-39.html` or `.../area-interna-limeira-39.html` and press "Entrar":

```powershell
py -m http.server 8000
```

Tools needed: Node.js 24, Bun, and Docker with Compose for the database, the e2e tests and the migrations.
The first computer had no Docker or PostgreSQL, which is why those checks are still pending.

The first user of an empty database is created with the operator CLI (see `api/README.md`):
`docker compose run --rm api node dist/cli/create-master.js --name "Full Name" --email person@limeira.eng.br`

## 4. Where the work is

- Branch `feat/frontend-v39-visual-base`, pushed. Pull request
  <https://github.com/jeffersonkl12/cde-pagamentos-limeira/pull/2> into `main`, open, **not merged**.
- The repository has no CI. Sourcery declined to review the pull request (325 files, limit 300).
- "Auto-fix" was switched on for the pull request in the first session only; it does not carry over.

Commits on top of `main`, oldest first:

| Commit | Content |
| --- | --- |
| `f8bae69` | api: stamped PDFs when sheets are released for the works |
| `1047c99` | docs: map of the prototype |
| `b212356` | front: visual base, shell, projects list and the screen inside a project |
| `7e701b8` | front: IFC reader opened from the project screen |
| `89d8e4b` | front: proposals list and dialogs |
| `bf54765` | api: files with a proposal request (migration `1797000000010`) |
| `c857cdd` | front: upload of those files |
| `08b10f8` | api: `.kmz` accepted in a request |
| `035e9e9` | front: new proposal request in seven steps |
| `6b1af91` | api: what the client, people and team screens need (migration `1797000000011`) |
| `06e20bc` | front: clients, client people and Limeira team |

## 5. How the work was being done

1. Map the prototype by reading its source (`docs/MOCKUP-MAP.md`).
2. Take one area at a time. Read the prototype's HTML, CSS and JavaScript for it.
3. Add what the api lacks first (permission in `domain/permissions`, DTO, service, unit and e2e tests).
4. Rebuild the screens: `services` (rules in plain TypeScript) → `composables` → `components` → `sections` →
   `pages`. Replace the sample data with calls to the api and delete what becomes unused.
5. Run the checks, then open the screen next to the prototype in a browser.
6. Record every difference in `docs/SUPOSICOES.md` and update section 14 of the map.
7. Commit the api and the front separately, and only when asked.

When the spec and the prototype disagree on a business rule, the portal followed the api or the spec and the
difference was recorded for the client to confirm.

### Comparing without a database

The browser checks used a temporary stand-in api: a small Node HTTP server on port `38201` answering
`/api/v1/auth/me` and the routes of the screen under test with invented data. Vite already proxies `/api` there
(`API_PROXY_TARGET` overrides it). The scripts were temporary files and are not in the repository. With Docker,
use the real stack instead.

### Checks

From `api/`:

```bash
npx eslint "{src,test}/**/*.ts"      # `npm run lint` also rewrites files (--fix)
npx tsc --noEmit -p tsconfig.json
npm test                             # 329 tests passed
npm run build
```

From `frontend/`:

```bash
bun run lint                         # baseline: 9 warnings and 1 info, no errors
bun run build
```

From the repository root, with Docker (**never run yet for this branch**):

```bash
docker compose up -d --wait
docker compose --profile test run --rm test
docker compose down                  # never with -v
docker compose run --rm -T api node dist/cli/export-openapi.js > api/docs/openapi.json
```

### Traps already met

- On Windows, files under `api/` are checked out with CRLF and under `frontend/` with LF. Keep what each file
  has, and run Prettier only on files you changed.
- `bun run lint:fix` reorders a class in `components/common/ConfirmDialog.component.vue`; restore that file
  unless the change is wanted.
- Problems solved earlier are in `frontend/docs/LESSONS.md` and `api/docs/LESSONS.md`.

## 6. Is the portal the same as the prototype?

**Not yet.** Part of it matches closely, part is partial or different, and part was not built. "Matches" means
the same structure, texts and behaviour at a glance; no pixel-level comparison was made. The shell differences
below show on every screen.

| Screen | State | How it was checked |
| --- | --- | --- |
| Login | matches | side by side |
| Projects list | matches | side by side |
| Proposals list | matches, without the contracting actions | side by side |
| New proposal request | matches, except S-85 | side by side |
| Schedule tab | matches | side by side |
| "Ver pedido" and approve / adjust dialogs | built | against the prototype source only |
| Clients list | matches, except S-87 | side by side (expanded row) |
| New client, edit client and master | built | against the source only |
| Client "Pessoas" | built | against the source only |
| Limeira "Pessoas" | built | top of the list side by side; editors and assignments against the source |
| IFC reader | built | not re-checked in the last comparison |
| Shell (top bar, menu) | partial | "Pagamentos" and "Início" in the menu; no "Painel completo", client selector, tab counters or profile name |
| Inside a project | partial | no breadcrumb, section anchors, avatars, person card, approval checklist, facades, floor layouts, BCF |
| Proposal reader | partial | short summary instead of the interactive proposal |
| Contract | partial | opens the PDF; no summary dialog |
| Follow-up ("Acompanhamento") | different | still on sample data |
| Notifications and bell | different | still on sample data |
| My profile | different | a page; the prototype has a dialog with photo |
| Prepare proposal | different | short dialog; the prototype has a full page |
| Painel completo, contracting actions, sheet viewer, person card, interactive proposal | not built | - |

Not compared at all: upload, new note and out-of-scope dialogs; replanning on Limeira's side; final delivery and
archive; installments 2 and 3; the team's view inside a project; phone width (except the new request).

## 7. What is still open

### 7.1 Verification (before merging)

- [ ] Run the api e2e tests: added or updated on this branch and never run.
- [ ] Apply migrations `1797000000010` and `1797000000011` to a database.
- [ ] Regenerate `api/docs/openapi.json`: the attachments were typed by hand and the later client, people and
      team changes are missing.
- [ ] Run the Docker Compose checks of `docs/RULER.md` section 6.
- [ ] Use the screens against the real api; so far only against the stand-in.
- [ ] Compare side by side the screens marked "against the source only".

### 7.2 Screens to build (suggested order)

1. "Acompanhamento" and the shell menu (removes the "Pagamentos" and "Início" differences).
2. Bell and notifications on the api, then "Meu perfil".
3. "Preparar proposta" and the contracting actions.
4. What is missing inside a project, then the sheet viewer.
5. Interactive proposal (needs the decision below).
6. "Painel completo" and the person card.

Screens still reading `frontend/src/services/mocks/`, which show invented records even against the real api:
"Início", "Pagamentos", "Acompanhamento", notices and the bell. Services involved: `project`, `finance`,
`contract`, `notice`, `task` (and `auth`, for the signed-in person of the mocks). Remove `services/mocks/` when
nothing uses it.

### 7.3 Decisions that block work

| Ref | Question | For |
| --- | --- | --- |
| G2 | The interactive proposal uses inline scripts, which the strict CSP forbids. Change the CSP or rebuild the template? | owner |
| G5, G11 | Google Maps preview and CNPJ lookup need external hosts or a route in the api. | owner |
| G7, G8 | May the client sign in the portal? Are signers chosen on resend? | client + api |
| G9 | Pix and boleto need a payment provider. | client |
| G12 | May "Solicitar ajustes" send notes? Spec and prototype disagree. | client |
| G24 | The sheet viewer needs `pdfjs-dist` and `pdf-lib`. Install them? | owner |
| S-87 | Confirm each difference in the clients, people and team screens (coordinator, who sees "Clientes", CNPJ). | client |

The other gaps (G1, G6, G13, G15 to G20) need api work and are listed in section 12 of the map.

### 7.4 Small debts

- `frontend/docs/RULER.md`, section 1 ("Mock phase"), lists only some of the services that already call the api.
- "At least one client master" is checked by the portal only (G23).
- `frontend/src/services/proposal.service.ts` still imports the mocks and nothing imports it: probably dead code.
- The executive upload and the person card do not use the new author per discipline yet (G14).

## 8. Prompt to resume

> Read `docs/HANDOFF.md`, then the files it lists. The prototype is in `<path of teste-modelo-v39>`. Continue
> rebuilding the portal so it matches the prototype, starting with item 1 of section 7.2. Check each screen side
> by side with the prototype, and tell me what is different. Do not commit or push unless I ask.
