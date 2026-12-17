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

## 2026-12-08 — Path alias pointing to `index.ts` crashes the app on startup

- **Symptom:** `Error: Cannot find module './modules/documents/index.ts'` when running the compiled app. Type check, lint, build, unit and e2e tests all passed.
- **Context:** found while testing a temporary `documents` domain with an alias, using `nest build` (tsc) and `node dist/main.js`.
- **Root cause:** the alias in `compilerOptions.paths` pointed to the `index.ts` file. The Nest CLI path rewriting kept the extension in the compiled `require()`, but only `.js` files exist in `dist/`.
- **Resolution:** aliases now point to the folder (`"@documents": ["./src/modules/documents"]`).
- **Prevention:** never include `index.ts` in an alias target. Boot the compiled app (`npm run start:prod`) before considering a task done.
- **Related files:** `tsconfig.json`
