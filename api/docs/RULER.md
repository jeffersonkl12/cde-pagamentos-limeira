# RULER — Engineering Rules for the `api` service (NestJS)

Mandatory rules for any AI agent (Claude, Cursor, Copilot, etc.) working inside the `api/` folder.
Read this file before writing or changing code here.

This service is one container of a multi-container repository. Repository-wide rules (folder layout, Docker Compose, environment files, adding services) live in [`../docs/RULER.md`](../docs/RULER.md) and win for anything outside `api/`. Paths in this file are relative to `api/`.

## 0. Core rules

- **Chat with the user in Brazilian Portuguese (pt-BR).**
- **Everything else is in English:** code, file and folder names, comments, logs, error messages, tests, commit messages and documentation.
- Check `docs/LESSONS.md` before implementing, so known bugs are not repeated.
- **NestJS ecosystem first:** before implementing any feature, check whether NestJS already provides it, built in or as an official `@nestjs/*` package (section 3, Reuse).
- Follow the existing architecture. If a rule here does not fit the task, say so and ask. Do not silently deviate.
- When unsure about a library API, check its official documentation. Do not guess.

When two rules conflict, the one higher in this list wins:

1. Correctness and security
2. NestJS and project conventions
3. Simplicity and readability
4. Reuse
5. Extensibility

## 1. Tech stack

| Area | Technology |
| --- | --- |
| Runtime | Node.js 24 |
| Language | TypeScript 5.9 |
| Framework | NestJS 11 (Express platform) |
| Tests | Jest 30, Supertest |
| Lint / format | ESLint 9 (typescript-eslint), Prettier |
| Package manager | npm (do not use yarn, pnpm or bun) |

| Database | PostgreSQL 17 |
| Data access | `@nestjs/typeorm` + `typeorm` 1.x + `pg` (migrations are SQL inside versioned classes; `synchronize` is always off) |
| Validation / config | `class-validator` + `class-transformer` (global `ValidationPipe`), `@nestjs/config` |
| API docs | `@nestjs/swagger` |
| Security | `argon2`, `helmet`, `cookie-parser` |

These were chosen in `docs/adr/0002-data-and-api-foundation.md` (repository root). Any other library still needs approval: propose options, starting with the NestJS ecosystem, and ask.

## 2. TypeScript

Typing is part of the design, not decoration. Model the domain with types first.

- Use `interface` for data contracts and `class` for behavior, DTOs and injectable providers.
- Use the type system fully where it makes code safer: generics, union types, `readonly`, utility types (`Pick`, `Omit`, `Partial`), discriminated unions and enums or literal unions.
- Declare explicit parameter and return types on public methods and exported functions.

Do not weaken or bypass the type system:

| Forbidden | Do instead |
| --- | --- |
| `any` | A specific type or a generic |
| `as SomeType`, `as unknown as T` | A type guard, or fix the source type (`as const` is fine) |
| Non-null assertion `!` on values | Handle the `null` / `undefined` case |
| `@ts-ignore`, `@ts-expect-error`, `eslint-disable` | Fix the underlying problem |
| `object`, `Function`, `{}` as types | Describe the actual shape or signature |

**`unknown` is allowed only at system boundaries** (`catch` clauses, external API responses, parsed JSON), and it must be narrowed immediately with a type guard or a validator. It must never travel into services or domain code. At these boundaries it is the safe choice: the alternative is `any` or a false assertion.

The only exception to the "no `!`" rule is the definite assignment of DTO and entity properties (`name!: string`) that are populated by the framework.

ESLint rejects `any`, `!`, type assertions and `@ts-` suppression comments, and ignores inline `eslint-disable` comments.

#### Example: narrowing external data

```ts
export interface ExchangeRate {
  readonly currency: string;
  readonly value: number;
}

function isExchangeRate(data: unknown): data is ExchangeRate {
  return (
    typeof data === 'object' &&
    data !== null &&
    'currency' in data &&
    typeof data.currency === 'string' &&
    'value' in data &&
    typeof data.value === 'number'
  );
}

export async function fetchExchangeRate(url: string): Promise<ExchangeRate> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Exchange rate request failed: ${response.status}`);
  }

  // Not allowed: (await response.json()) as ExchangeRate
  const data: unknown = await response.json();
  if (!isExchangeRate(data)) {
    throw new Error('Invalid exchange rate payload');
  }

  return data;
}
```

Once a validation library is chosen, prefer its schemas over handwritten guards.

## 3. Design principles

### SOLID (always)

| Principle | In this project |
| --- | --- |
| Single responsibility | Controllers handle HTTP, services hold business rules, repositories handle persistence |
| Open/closed | Add behavior with new providers or strategies instead of growing `if` / `switch` chains |
| Liskov substitution | Implementations must honor their contract; no "not supported" methods |
| Interface segregation | Small, focused interfaces |
| Dependency inversion | Depend on abstractions and receive them through Nest dependency injection |

TypeScript interfaces do not exist at runtime, so Nest cannot inject them directly. Use an `abstract class` as the contract and token, or a `Symbol` token with `@Inject()` (in that case, import the interface with `import type`).

#### Example: dependency inversion with a swappable implementation (Strategy)

Justified here only if a second storage provider is a realistic next step. With a single, stable implementation, inject the concrete class.

```ts
// document-storage.interface.ts: the contract is also the injection token
export abstract class DocumentStorage {
  abstract save(key: string, content: Buffer): Promise<void>;
}
```

```ts
// local-document-storage.service.ts
@Injectable()
export class LocalDocumentStorage implements DocumentStorage {
  async save(key: string, content: Buffer): Promise<void> {
    await writeFile(join(tmpdir(), basename(key)), content);
  }
}
```

```ts
// documents.service.ts: knows the contract, not the implementation
@Injectable()
export class DocumentsService {
  constructor(private readonly storage: DocumentStorage) {}

  async upload(name: string, content: Buffer): Promise<void> {
    await this.storage.save(name, content);
  }
}
```

```ts
// documents.module.ts: the only place that picks the implementation
@Module({
  providers: [
    DocumentsService,
    { provide: DocumentStorage, useClass: LocalDocumentStorage },
  ],
  exports: [DocumentsService],
})
export class DocumentsModule {}
```

Moving to another provider means adding one class and changing `useClass`. `DocumentsService` stays untouched.

### Clean and simple code

- Prefer the obvious solution over the clever one. Optimize only for a measured problem.
- Small functions, descriptive names, early returns, no magic numbers or strings.
- Comments explain **why**, not what.
- Remove dead code and unused imports.

### Reuse

Before writing anything, check in this order and stop at the first that solves the problem:

1. This codebase.
2. NestJS built-ins: pipes (`ValidationPipe`), guards, interceptors (`ClassSerializerInterceptor`, `FileInterceptor`), exception filters, `Logger`, API versioning.
3. Node.js and already installed dependencies (`package.json`).
4. Official NestJS packages (`@nestjs/*`).
5. A well-maintained third-party library.
6. Your own implementation.

| Need | Official option to evaluate first |
| --- | --- |
| Configuration and environment variables | `@nestjs/config` |
| API documentation (OpenAPI) | `@nestjs/swagger` |
| Authentication | `@nestjs/passport`, `@nestjs/jwt` |
| Rate limiting | `@nestjs/throttler` |
| Caching | `@nestjs/cache-manager` |
| Scheduled tasks | `@nestjs/schedule` |
| Queues and background jobs | `@nestjs/bullmq` |
| In-process events | `@nestjs/event-emitter` |
| Health checks | `@nestjs/terminus` |
| Database integration | `@nestjs/typeorm`, `@nestjs/mongoose` |
| HTTP client with Nest integration | `@nestjs/axios` (for simple calls, native `fetch` is enough) |

The table is not exhaustive: check the [NestJS documentation](https://docs.nestjs.com) before concluding that something does not exist.

Installing any package (steps 4 and 5):

- **Ask before installing**, stating what it solves.
- **Match the project's NestJS major version (11).** Newer majors exist, and a plain `npm install` may pull an incompatible release. Check first with `npm view <package>@<version> peerDependencies`.
- Never use `--force` or `--legacy-peer-deps` to silence a version conflict.

Do not duplicate business rules. Do not merge code that only looks alike but changes for different reasons.

### Design patterns

Use a known pattern (Strategy, Factory, Adapter, Facade, Proxy, Repository, Observer, etc.) when **both** are true:

- the problem actually matches the pattern, and
- there is a concrete, likely path of growth (for example, more than one payment or storage provider).

Never apply a pattern just to apply it. Check first whether Nest already provides it (guards, interceptors, pipes, exception filters, custom providers).

### Scalability

Build so the code can grow, without building features nobody asked for.

- **Do:** clear module boundaries, injected dependencies, externalized configuration, stateless services, pagination on list endpoints, async I/O.
- **Do not:** add layers, options or abstractions for hypothetical requirements.
- Configuration comes from environment variables, read and validated in one place. No `process.env` scattered through the code and no hardcoded secrets.

## 4. NestJS architecture

Follow the official NestJS recommendations and structure.

- One module per business domain. A module exports only what other modules need.
- Controllers contain no business logic.
- Validate all external input at the boundary with DTO classes and pipes.
- Throw Nest HTTP exceptions or map domain errors with exception filters.
- Never instantiate a provider with `new`; inject it.
- Avoid circular dependencies. Needing `forwardRef()` is a sign to redesign the boundary.
- Use the Nest CLI to scaffold (`npx nest g module|controller|service <name>`), then adjust to these rules.

## 5. Folders and files

```text
src/
├── main.ts
├── app.module.ts
├── common/                      # cross-domain code: guards, filters, pipes, utils
│   └── index.ts
├── config/                      # environment and application configuration
│   └── index.ts
└── modules/
    └── documents/               # one folder per business domain
        ├── index.ts             # public API of the domain
        ├── documents.module.ts
        ├── documents.controller.ts
        ├── documents.service.ts
        ├── documents.service.spec.ts
        ├── dto/
        │   ├── create-document.dto.ts
        │   └── update-document.dto.ts
        └── entities/
            └── document.entity.ts
```

- Organize by business domain first, then by file type inside the domain.
- Maximum depth: three folder levels below `src/` (`src/modules/documents/dto/`).
- Create a type subfolder (`dto/`, `entities/`, `interfaces/`) when there are two or more files of that type.
- When a folder passes about eight files, split it by type or by subdomain.
- Do not create empty or single-purpose folders "for the future".

### Naming

- Files: `kebab-case` with a type suffix, `<name>.<type>.ts`: `.module`, `.controller`, `.service`, `.repository`, `.dto`, `.entity`, `.interface`, `.enum`, `.guard`, `.pipe`, `.filter`, `.interceptor`, `.spec`.
- Classes and interfaces: `PascalCase` (`DocumentsService`). No `I` prefix on interfaces.
- Variables and functions: `camelCase`. Global constants: `UPPER_SNAKE_CASE`.

## 6. Imports, aliases and barrel files

- Each domain and shared folder has its own alias: `@documents`, `@common`, `@config`.
- Aliases must not collide with npm scopes in use (such as `@nestjs`).

```ts
// From another domain: use the alias
import { DocumentsService } from '@documents';

// Inside the same domain: use a short relative path
import { DocumentsService } from './documents.service';

// Never: reach into another domain's internals
import { DocumentsService } from '../documents/documents.service';
```

Barrel rules (`index.ts`):

- One barrel at the root of each domain or shared folder. No barrels in subfolders.
- It exports only the public API, with explicit named exports. Prefer `export type` for interfaces and types.
- **A file never imports its own domain's barrel.** NestJS warns that this causes circular dependencies and unresolved providers.
- If a circular import appears, fix the domain boundary. Do not hide it with `forwardRef()`.

### Example: adding the `documents` domain

`@common`, `@config`, `@domain`, `@database`, `@infra`, `@audit` and `@health` are already registered. `src/modules/health` is the reference domain: copy its shape. `src/domain` is **pure** (no Nest, no database, no clock): rules are plain functions with unit tests. Every new domain needs its barrel and **all three** alias entries, because `nest build` resolves `paths` but Jest does not read them.

```ts
// src/modules/documents/index.ts
export { DocumentsModule } from './documents.module';
export { DocumentsService } from './documents.service';
```

```jsonc
// tsconfig.json → compilerOptions.paths
"@documents": ["./src/modules/documents"]

// package.json → jest.moduleNameMapper
"^@documents$": "<rootDir>/modules/documents"

// test/jest-e2e.json → moduleNameMapper
"^@documents$": "<rootDir>/../src/modules/documents"
```

An alias resolves only to the barrel. In `tsconfig.json`, point it to the **folder**, never to `index.ts`: the extension is copied into the compiled `require()` and the app crashes on startup, even though build and tests pass. Do not add wildcard aliases (`@documents/*`): they expose the domain's internals.

## 7. Testing and definition of done

- New business rules need unit tests (`*.spec.ts` next to the source file). New endpoints need an e2e test in `test/`.
- Every bug fix includes a test that fails without the fix.

#### Example: unit test with a replaced dependency

Provide only what the test needs. No type assertions are required.

```ts
// documents.service.spec.ts
describe('DocumentsService', () => {
  it('stores the uploaded content', async () => {
    const save = jest.fn();
    const moduleRef = await Test.createTestingModule({
      providers: [
        DocumentsService,
        { provide: DocumentStorage, useValue: { save } },
      ],
    }).compile();
    const content = Buffer.from('hello');

    await moduleRef.get(DocumentsService).upload('a.txt', content);

    expect(save).toHaveBeenCalledWith('a.txt', content);
  });
});
```

A task is done only when all of these pass. Run the first group from `api/`:

```bash
npm run lint
npm run build
npm test
npm run test:e2e
npm run start:prod   # must boot without errors; stop it afterwards
```

Then, if the change touches the `Dockerfile`, `package.json`, dependencies or environment variables, also run the container checks from the repository root (see section 8):

```bash
docker compose build api
docker compose up -d --wait        # db + migrate + api; stop it afterwards with `docker compose down`
docker compose --profile test run --rm test   # e2e tests against the real database
```

If something fails or was skipped, report it. Never claim success without running the checks.

## 8. Container

The `api/` folder is built and run as a Docker container, defined by `api/Dockerfile` and wired up in the root `compose.yaml`. The container is the unit of delivery: everything the service needs must be inside this folder or arrive through environment variables.

- **Do not import anything from outside `api/`.** The Docker build context is this folder; code from sibling folders is invisible to it. Talk to other services over the network.
- **`GET /health` must keep answering `200` with no authentication.** The image `HEALTHCHECK` and Compose rely on it. Add readiness checks (database, queues) inside `HealthService`, not on another route.
- **Stateless.** Keep no state in memory or on the container filesystem that must survive a restart or be shared between instances. The runtime container is read-only except `/tmp`.
- **Configuration only through environment variables.** Every variable must be declared in three places: read in `src/` (one place, see section 3), passed in the root `compose.yaml` under `services.api.environment`, and documented in the root `.env.example`. Never read `.env` files from code.
- **The service listens on port `38201` inside the container** (`PORT`, deliberately uncommon to avoid collisions with other stacks). PostgreSQL uses `54871`. The host port and the reverse proxy are configured in Compose.
- **Two database roles.** The API connects as the app role (DML only). Only the one-shot `migrate` service holds DDL rights. Never add DDL to application code, and never put a database password in a file other than `.env`.
- **Tests that touch the database run in the `test` Compose service** (`docker compose --profile test run --rm test`), against the separate `cde_test` database, never against development data.
- **The Node version in the `Dockerfile` (`NODE_VERSION`) must match section 1.** Change both together.
- **Dockerfile stages:** `dev` (watch mode, used by the Compose override), `build`, and `runtime` (the production image: compiled `dist/`, production dependencies, non-root `node` user). Keep `runtime` free of dev dependencies and source files.
- After a dependency or `Dockerfile` change, rebuild the image (`docker compose build api`); the dev container does not pick it up on its own.

## 9. Lessons learned (`docs/LESSONS.md`)

When you find a significant bug or error (wrong behavior, data or security risk, build or runtime failure, or a non-obvious cause), **ask the user whether to record it** in `docs/LESSONS.md`. Do not write to it without approval. Typos and trivial mistakes do not belong there.

Use the entry template at the top of that file.
