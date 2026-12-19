# ADR 0001 — Technology and repository layout

- **Status:** accepted for the items under "Decision"; the items under "Open points" are not decided.
- **Date:** 2026-12-16
- **Context:** `docs/spec/ESPECIFICACAO-TECNICA-BACKEND.md` is technology-agnostic on purpose (spec ADR-01, decision D-01): it states required capabilities, not tools. This ADR records the choices made for this repository.

## Decision

1. **Stack of the `api` service:** NestJS 11, TypeScript 5.9, Node.js 24, npm. Rules: `api/docs/RULER.md`.
2. **One folder, one container.** Every top-level folder is a service with its own `Dockerfile`, toolchain and rules, and runs as its own container. Other languages (for example Python) are allowed per service. Orchestration is in the root `compose*.yaml` files. Rules: `docs/RULER.md`.
3. **Origin:** the layout comes from the `template-api-v1` repository (NestJS template adapted to the container-per-folder concept).
4. **Environment:** Docker and Traefik on the existing VPS, as required by the spec (section 13). Production Compose labels live in `compose.prod.yaml`.
5. **Naming language (decided 2026-12-16):** code, identifiers, database, API paths and environment variables are in **English**. Portuguese business terms from the spec are mapped in `docs/GLOSSARY.md`; a term must be added there before it is used in code. The spec's Portuguese names (for example `propostas`, `DOMINIO`) are illustrative, not binding.
6. **Front end:** decided in ADR 0003 (Vue 3 and Bun, in `frontend/`, served by nginx on the same origin as the `api`).

## Consequences

- The capabilities the spec asks of the technology (spec section 2.1) must be met inside the NestJS ecosystem. Check each one before relying on it: official `@nestjs/*` packages first (`docs/RULER.md` of `api`, section 3).
- The spec's `dominio/`, use-case and port/adapter structure maps to NestJS modules and providers; the pure domain rules must not depend on the framework (spec section 11.3).

## Open points (not decided; do not choose without asking)

1. ~~**Database, data access and migrations** (spec D-16).~~ Decided in ADR 0002 (PostgreSQL, TypeORM, SQL migrations).
2. ~~**Language of text shown to people.**~~ Decided in ADR 0002: English error codes, pt-BR messages from one catalog.
3. Remaining open decisions of the spec (`D-02` to `D-15`) stay in section 17 of the spec.
