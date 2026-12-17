# LESSONS — Known Errors and Problems

Read this before implementing, so the same problem is not repeated.

- Add an entry only after the user approves it.
- Record significant bugs and non-obvious causes, not typos.
- Newest entries go first. Update an existing entry instead of duplicating it.
- Write in English.

## Entry template

```markdown
## YYYY-MM-DD — Short title

- **Symptom:** what was observed, including the error message
- **Context:** where and when it happens
- **Root cause:** why it happens
- **Resolution:** what was changed
- **Prevention:** what to do from now on
- **Related files:** paths
```

---

## 2026-12-17 — A suite that delivers the whole outbox breaks the other e2e suites

- **Symptom:** when all e2e suites ran together, `identity` failed with `duplicate key value violates unique constraint "users_limeira_name_idx"` and the invitation test of the notifications suite found no e-mail (`message` undefined).
- **Context:** `test/notifications.e2e-spec.ts` calls `OutboxDispatcher.dispatch`; Jest runs suites in parallel against one database.
- **Root cause:** the dispatcher delivers every due row and clears its payload, including the invitation tokens that other suites read with `world.invitationTokenFor`. A batch of 500 rows could also be filled by other suites' rows before the test's own. Fixed person names (`Ana Souza`) collided across suites too.
- **Resolution:** `npm run test:e2e` runs every suite except notifications in parallel, then the notifications suite alone. Names in the suite are made unique.
- **Prevention:** a test that consumes shared, global state (the whole outbox, rate limits, sequences) runs alone. Use `unique()` for any name with a unique index.
- **Related files:** `package.json`, `test/notifications.e2e-spec.ts`

## 2026-12-17 — `UPDATE ... RETURNING` through `DataSource.query` returns `[rows, count]`

- **Symptom:** `TypeError: Cannot read properties of undefined (reading 'to')` in the outbox dispatcher: every row looked empty.
- **Context:** the lease query was `UPDATE outbox ... RETURNING id, kind, payload, attempts`, run with `dataSource.query`.
- **Root cause:** with the pg driver, TypeORM returns `[rows, affectedCount]` for `UPDATE` and `DELETE`, but plain rows for `SELECT`, `INSERT ... RETURNING` and CTEs.
- **Resolution:** the update is wrapped in `WITH leased AS (UPDATE ... RETURNING ...) SELECT ... FROM leased`, which returns plain rows.
- **Prevention:** never read rows from a bare `UPDATE`/`DELETE ... RETURNING` through `query`; use a CTE, or `manager.createQueryBuilder().update().returning()`. Cover the query with an e2e test.
- **Related files:** `src/modules/notifications/services/outbox-dispatcher.service.ts`

## 2026-12-17 — ESM-only packages cannot be loaded by Jest 30 here

- **Symptom:** `Must use import to load ES Module: /app/node_modules/@nestjs/schedule/dist/index.js` when a test imported a module using `@nestjs/schedule` 12.
- **Context:** `@nestjs/schedule` 12.x declares `"type": "module"`; the project compiles to CommonJS and Jest runs without ESM support.
- **Root cause:** the latest major of the package is ESM-only, although its peer range (`^11 || ^12`) accepts Nest 11. `nest build` and the app itself did not show the problem; only Jest did.
- **Resolution:** pinned `@nestjs/schedule` to 6.1.3 (CommonJS, peer `^10 || ^11`).
- **Prevention:** before installing a package, check `"type"` and `exports` in its `package.json` (`npm view <pkg> type`) and import it from a unit or e2e test right after installing it. An older CommonJS major that matches Nest 11 is fine.
- **Related files:** `package.json`

## 2026-12-08 — Path alias pointing to `index.ts` crashes the app on startup

- **Symptom:** `Error: Cannot find module './modules/documents/index.ts'` when running the compiled app. Type check, lint, build, unit and e2e tests all passed.
- **Context:** found while testing a temporary `documents` domain with an alias, using `nest build` (tsc) and `node dist/main.js`.
- **Root cause:** the alias in `compilerOptions.paths` pointed to the `index.ts` file. The Nest CLI path rewriting kept the extension in the compiled `require()`, but only `.js` files exist in `dist/`.
- **Resolution:** aliases now point to the folder (`"@documents": ["./src/modules/documents"]`).
- **Prevention:** never include `index.ts` in an alias target. Boot the compiled app (`npm run start:prod`) before considering a task done.
- **Related files:** `tsconfig.json`
