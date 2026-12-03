# Catalog — Project Context

A WellForge full-stack service.

WellForge full-stack monorepo: **Spring Boot 4 Kotlin** backend + **React TypeScript Vite** frontend.

## Stack & pinned versions

| Layer | Tech | Version |
|---|---|---|
| Backend framework | Spring Boot | 4.0.0 |
| Backend language | Kotlin | 2.1.20 |
| JVM | Java (temurin) | 21 |
| Data access | jOOQ | see `backend/pom.xml` |
| Migrations | Liquibase | see `backend/pom.xml` |
| Modularity | Spring Modulith BOM | see `backend/pom.xml` |
| Test (integration) | Testcontainers BOM | see `backend/pom.xml` |
| Logging | kotlin-logging-jvm | see `backend/pom.xml` |
| Test | MockK / Kotest | see `backend/pom.xml` |
| Frontend | React + TypeScript + Vite | see `frontend/package.json` |

> Backend and frontend versions are **not** repeated here. They live in `backend/pom.xml`
> `<properties>` and `frontend/package.json`, and a copy in this file is a copy that goes
> stale: this table used to claim jOOQ 3.19.18 and Testcontainers 1.20.4 while the pom
> pinned 3.19.38 and 1.21.4. Read the pin from the file that enforces it.
| UI | Mantine + Tailwind v3 | — |
| Routing / data | TanStack Router / Query | — |
| FP / effects | Effect TS | — |
| Tooling | mise (Node 22, pnpm 10, Maven 3.9.9) | — |

> **SB4 note:** `spring-boot-starter-web` was renamed to `spring-boot-starter-webmvc`.
> jOOQ is pinned explicitly because its BOM property name changed in Spring Boot 4.

## mise commands

| Command | Action |
|---|---|
| `mise run install` | Install backend + frontend deps |
| `mise run build` | Build both services |
| `mise run test` | Test both services |
| `mise run lint` | Lint both services |
| `mise run dev` | Start both services |
| `mise run backend:build` | Compile backend |
| `mise run backend:test` | Backend tests |
| `mise run backend:run` | Start Spring Boot (Docker Compose DB starts automatically) |
| `mise run backend:generate` | Regenerate jOOQ sources from Liquibase changelogs |
| `mise run backend:lint` | ktlint check |
| `mise run frontend:dev` | Vite dev server |
| `mise run frontend:build` | Production build |
| `mise run frontend:lint` | ESLint |
| `mise run frontend:test` | Vitest |
| `mise run git-policy` | Apply the linear-history git config to this clone (run once) |

## Git policy — linear history + Conventional Commits

- **No merge commits, ever.** Rebase onto `main` and integrate fast-forward
  (`git rebase main`, then `git merge --ff-only`); PRs merge as **squash or rebase**.
  CI (`linear history`) fails on any merge commit in the PR range, and branch protection
  has `required_linear_history`. `git log --oneline` is the changelog; `git bisect` stays honest.
- **Conventional Commits** (`type(scope)!: description`) — CI (`commit messages`) lints every
  commit in a PR, and `mise run release` derives the version + CHANGELOG from them.
- **Releases** follow `RELEASING.md` — this project's checks before, steps after and rules.
  Read it before any release, whichever tool runs it (`/wellforge:release` loads it).
- Run **`mise run git-policy`** once per clone: sets `merge.ff=only` and `pull.rebase=true`
  locally, so `git merge` / `git pull` cannot create a merge commit in the first place.

## Monorepo layout

```
catalog/
├── backend/        Spring Boot 4 Kotlin service
├── frontend/       React + TypeScript + Vite app
├── specs/          spec-driven feature work
├── mise.toml       pinned tools + aggregate tasks
├── docker-compose.yml   local PostgreSQL
├── AGENTS.md            # project context (canonical — CLAUDE.md imports it)
└── CLAUDE.md
```

## Backend conventions

- **Spring Modulith** — code is organised into application modules. Module boundaries are declared
  in `package-info.java` files via `@ApplicationModule` (Kotlin has no package-level annotations, so
  these are `.java` even in a pure-Kotlin project — this is intentional, not a mistake).
  `ModularityTest` verifies module dependencies; keep it green.
- **Base package:** `com.example.catalog`. Shared infrastructure lives under
  `com.example.catalog.common` (model / web / config). Add feature modules as sibling packages.
- **Error handling** — domain code returns `Result<T>` (`Success`/`Failure(DomainError)`); never
  throw across module boundaries. `GlobalExceptionHandler` maps exceptions to HTTP responses.
- **jOOQ — NEVER edit generated sources.** Records are generated into
  `target/generated-sources/jooq/` (package `com.example.catalog.dal.jooq`) from the Liquibase
  changelogs. Change the schema by adding a changelog, then run `mise run backend:generate`.
- **Liquibase changelogs** — master file at `src/main/resources/db/changelog/db.changelog-master.yaml`
  with `includeAll` over `changes/`. The dual-DBMS pattern keeps a Postgres migration (runtime) and an
  H2 mirror (jOOQ codegen) per change. Liquibase is the source of truth for the schema.
- **Logging** — `kotlin-logging` (`private val logger = KotlinLogging.logger {}`).

## Frontend conventions

- **Types not interfaces**, **arrow functions not declarations**, **one component per file**,
  **one hook per file**. Logic lives in hooks, never in component bodies.
- **Feature-first** — each feature is a vertical slice under `src/features/<name>/`
  (`components/`, `hooks/`, `types.ts`, `<Name>Page.tsx`). Code shared by ≥2 features moves up to
  `src/components/`, `src/hooks/`, `src/contexts/`, `src/utils/`.
- **Mantine** for UI components; **Tailwind v3** for layout/spacing only.
- **TanStack Router** for routing (lazy-load every page), **TanStack Query** for server state,
  **React Hook Form + Effect Schema** for forms, **Effect TS** for async/validation/error handling.
- **Env vars** are `VITE_`-prefixed, typed in `src/vite-env.d.ts`, accessed only via
  `src/config.ts`. Their **values live in the root `mise.toml` `[env]` block**, not in a
  dotenv file — this project has none. Vite reads `VITE_`-prefixed vars from the process
  environment, and `mise run frontend:*` puts them there. Adding a var means editing two
  places: `vite-env.d.ts` (the type) and `mise.toml` (the value). Local overrides go in
  `.mise.local.toml` (gitignored). Everything `VITE_` is inlined into the browser bundle,
  so none of it is ever secret.
- The `@/` import alias maps to `src/`. ESLint runs with `--max-warnings 0`.

## Feature workflow

Feature work follows the **spec-driven workflow**: author a spec under `specs/` and drive it with the
wellforge plugin commands `/wellforge:spec` → `/wellforge:plan` → `/wellforge:tasks` →
`/wellforge:orchestrate`. See `specs/README.md`.

**Project rigor tier: `production`** (recorded in `.forge/manifest.json`). It sets the default
ceremony for new work — see the wellforge `rigor-tiers` skill.
Full rigor: every feature runs the complete pipeline and gates (80% coverage, SAST, eval).

## Architecture decisions

- [20261203] Case-insensitive matching on both sides — a folding rule that depends on locale, library or neighbouring characters makes the same input match in one place and not another (stored vs query, filter vs order, expression vs index): fold in the database with one named collation, `upper(x COLLATE "und-x-icu") COLLATE "C"` on both sides and in the index; never `lower()` on the default collation or JVM case-insensitive comparison for user-visible names (see docs/adr/20261203-case-insensitive-prefix-match-icu-upper.md)
- [20261203] Same-origin API path — a piece of the request path that exists only in dev or preview (proxy, allow-list, host env var) gets assumed in deployment where nothing provides it: keep `/api` same-origin, add no CORS allow-list, and confirm `/api` is routed to the backend for any deployment (see docs/adr/20261203-same-origin-api-path.md)
- [20261203] Query parameters bound as raw `String?` and validated in one ordered `Result` parser — framework conversion or rejection before domain rules makes error order depend on framework internals, and the same applies to path, body and message-payload bindings: parse through a smart constructor, not typed `@RequestParam` with bound annotations or new framework exception handlers (see docs/adr/20261203-query-parameters-parsed-as-domain-input.md)
- [20261203] List endpoints return `{items, page, size, totalElements, totalPages}`, zero-based — an unwritten convention gets copied by the first endpoint and breaks clients on the next: reuse this envelope, past-end is `200` with empty items, and do not serialise framework `Page` types (see docs/adr/20261203-offset-pagination-envelope.md)
- [20261203] Coverage measures hand-written code only — a metric that counts code nobody writes invites tests that lift the number without checking behaviour: keep the generated-jOOQ exclude narrow, and never lower the 80% gate or widen excludes to make a red gate pass (see docs/adr/20261203-exclude-generated-jooq-from-coverage.md)
- [20261203] Identifier case fixed in one place for every DSLContext — a name spelled under one database's case-folding rules (generated classes, hand-written SQL, a test helper) and executed against another's resolves to nothing or to the wrong object, and fails only on the path that renders it: render names lower-case through the one `DefaultConfigurationCustomizer` in `common/config` (`Settings.withCatalogDefaults()`), and give every context outside the auto-configured bean the same settings (see docs/adr/20261203-jooq-lower-case-name-rendering.md)
