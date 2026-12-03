---
spec: 20261203
generated: 2026-12-03
synced: 2026-12-03
---

# Tasks: Product search by name prefix

Contract: `plan.md` (approved, production; amended 2026-12-03, amendments A1-A4). Task text names plan sections and test ids
(BU1-BU7, BI1-BI2, FU1-FU3, FC1-FC3) instead of repeating them. `design.md` (draft) supplies
copy, layout and the two a11y additions (`SearchAnnouncer`, `useResultsFocus`).

Two independent tracks (no `deps:` edge crosses between them until T20):
**backend** T1 -> T2, T3, T4 -> T5 -> T6 -> T7 -> T21 -> T8 -> T9; **frontend** T10, T11, T12 ->
T13, T14 -> T15 -> T16, T17 -> T18 -> T19. T20 closes both.

## Backend track

- [x] T1: [backend] Compile `src/main/java` so module declarations take effect (build fix) — refs: none directly (indirect enabler for every backend AC: without it `products` importing `common.model.Result` fails `ModularityTest`; flagged, not scope creep, see plan "Prerequisite") — deps: none
  - touch: `backend/pom.xml`, `backend/src/main/java/com/example/catalog/dal/package-info.java`, `backend/src/test/kotlin/com/example/catalog/ModularityTest.kt`
  - done when: after `mise run backend:build`, `backend/target/classes/com/example/catalog/common/package-info.class` and `.../dal/package-info.class` exist; `mise run backend:test` is green including the new `ModularityTest` assertions that `common` and `dal` are OPEN modules (assertions seen red before the pom fix, per plan R4)
- [x] T2: [backend] Create the `products` table, prefix index and jOOQ classes; exclude generated jOOQ from JaCoCo — refs: AC-1.3, AC-1.5 (schema and the `und-x-icu` index carry case-insensitive matching and ordering; no AC is observable from this task alone) — deps: T1
  - touch: `backend/src/main/resources/db/changelog/changes/*`, `backend/pom.xml`
  - done when: `mise run backend:generate` creates `backend/target/generated-sources/jooq/com/example/catalog/dal/jooq/tables/Products.java`; `mise run backend:test:integration` is green with migration 002 applied to the Testcontainers `postgres:16-alpine` (first check of plan R1: collation present); `mise run backend:test` still green; `pom.xml` JaCoCo config excludes `**/catalog/dal/jooq/**`
- [x] T3: [backend] Add the `products` module skeleton and `ProductSearchQuery.parse` with page/DTO types — refs: US-2, AC-1.6, AC-1.9, AC-1.10, AC-2.1, AC-2.2, AC-2.3, AC-2.4, AC-2.5, AC-2.6, AC-2.8 — deps: T1
  - touch: `backend/src/main/java/com/example/catalog/products/package-info.java`, `backend/src/main/kotlin/com/example/catalog/products/api/**`, `backend/src/test/kotlin/com/example/catalog/products/api/**`
  - done when: `ProductSearchQueryTest` (BU1) passes via `cd backend && mvn -q test -Dtest=ProductSearchQueryTest` (defaults, trim, bounds 1/100 and 100/101, exact messages, first-failure order matrix, NUL rejection, `Long` offset) and `ModularityTest` stays green with the `products` module present
- [x] T4: [backend] Log 5xx `DomainError` causes in `toResponse()` — refs: AC-2.9 — deps: none
  - touch: `backend/src/main/kotlin/com/example/catalog/common/web/GlobalExceptionHandler.kt`, `backend/src/test/kotlin/com/example/catalog/common/web/GlobalExceptionHandlerTest.kt`
  - done when: `cd backend && mvn -q test -Dtest=GlobalExceptionHandlerTest` passes with the new BU6 cases (`DatabaseError`/`UnexpectedError` -> 500 `{"message":"Internal error"}` and the cause present in the captured log, absent from the body)
- [x] T5: [backend] Implement `escapeLikePattern` and `ProductRepository` (count + page, ICU upper/C collation SQL) — refs: AC-1.1, AC-1.2, AC-1.3, AC-1.4, AC-1.5, AC-1.8, AC-2.9 — deps: T2, T3
  - touch: `backend/src/main/kotlin/com/example/catalog/products/dal/**`, `backend/src/test/kotlin/com/example/catalog/products/dal/**`
  - done when: `LikePatternTest` (BU2: `100%`, `a_`, `a\`, `\%` table) and `ProductRepositoryTest` (BU3: rendered SQL has `und-x-icu`, `collate "C"`, `like ... escape '\'`, `order by <key>, id`; binds are escaped prefix, limit, offset; row mapping; `DataAccessException` -> `DatabaseError`) pass via `cd backend && mvn -q test -Dtest='LikePatternTest,ProductRepositoryTest'`
- [x] T6: [backend] Implement `ProductSearchService` (totals, page skipping) — refs: AC-1.6, AC-1.7, AC-2.7 — deps: T3, T5
  - touch: `backend/src/main/kotlin/com/example/catalog/products/services/**`, `backend/src/test/kotlin/com/example/catalog/products/services/**`
  - done when: `ProductSearchServiceTest` (BU4, MockK repo) passes via `cd backend && mvn -q test -Dtest=ProductSearchServiceTest`: `totalPages` at totals 0/1/20/21/45, page query not called at `total == 0` or `offset >= total`, repository failures propagate unchanged
- [x] T7: [backend] Add `GET /api/products/search` controller — refs: AC-1.6, AC-2.8, AC-2.9 — deps: T3, T4, T6
  - touch: `backend/src/main/kotlin/com/example/catalog/products/presentation/**`, `backend/src/test/kotlin/com/example/catalog/products/presentation/**`
  - done when: `ProductSearchControllerTest` (BU5) passes via `cd backend && mvn -q test -Dtest=ProductSearchControllerTest` (fold: 200 body shape, 400 `{message}` only, 500 `Internal error`) and `mise run backend:test` shows `ModularityTest` green
- [ ] T21: [backend] Return only `{message}` for container-level 400s under `/api/**` (`ApiErrorAttributes`) — refs: AC-2.8 (plan amendment A1; R5 realised) — deps: T4, T7
  - touch: `backend/src/main/kotlin/com/example/catalog/common/web/ApiErrorAttributes.kt`, `backend/src/test/kotlin/com/example/catalog/common/web/ApiErrorAttributesTest.kt`
  - done when: `cd backend && mvn -q test -Dtest=ApiErrorAttributesTest` passes (BU8: `/api/products/search` and `/api` with status 400 -> exactly `{"message":"Bad request"}`, also when the exception/message attributes contain `org.apache`, `select`, `%zz`; 404 and 500 under `/api` and 400 on `/` and `/apix/x` -> delegated default keys; context path `/ctx` + `/ctx/api/x` -> matched); the existing BI1 probe passes via `cd backend && mvn -q --no-transfer-progress test-compile failsafe:integration-test failsafe:verify -Dit.test='ProductSearchIT#malformed*'` (status 400, body keys exactly `[message]`; T21 runs that file, it does not edit it: it is T8's work in progress, uncommitted in this worktree, so dispatch T21 here or after that work is committed); `mise run backend:test` green including `ModularityTest`; `mise run backend:lint` clean
- [ ] T8: [backend] Add `ProductSearchIT` end-to-end over real HTTP (and move the IT base to `RANDOM_PORT`) — refs: AC-1.1, AC-1.2, AC-1.3, AC-1.4, AC-1.5, AC-1.6, AC-1.7, AC-1.8, AC-1.9, AC-1.10, AC-2.1, AC-2.2, AC-2.3, AC-2.4, AC-2.5, AC-2.6, AC-2.7, AC-2.8, AC-3.11 (backend half of the cross-stack fixture) — deps: T2, T5, T6, T7, T21
  - touch: `backend/src/test/kotlin/com/example/catalog/AbstractIntegrationTest.kt`, `backend/src/test/kotlin/com/example/catalog/products/ProductSearchIT.kt`
  - done when: `mise run backend:test:integration` is green including `ProductSearchIT` (every AC row of plan BI1, the `100% & #+é` raw-URI fixture, the single-key-`message` helper on every 400, the `EXPLAIN` with `enable_seqscan = off` using `products_name_prefix_idx`, the `prefix=%zz` probe asserting the exact body `{"message":"Bad request"}` through the AC-2.8 helper, per plan amendment A1 / T21) and `DatabaseIsolationIT` still green
- [ ] T9: [backend] Add `ProductSearchFailureIT` (real SQL failure -> generic 500, cause logged) — refs: AC-2.9 — deps: T4, T8
  - touch: `backend/src/test/kotlin/com/example/catalog/products/ProductSearchFailureIT.kt`
  - done when: `mise run backend:test:integration` is green including `ProductSearchFailureIT` (BI2): after `ALTER TABLE products RENAME TO products_offline` the endpoint returns exactly `{"message":"Internal error"}`, the captured log holds the cause, the body does not, and the table is renamed back in `@AfterEach`

## Frontend track

- [x] T10: [frontend] Frontend test infrastructure (jest-dom matchers, user-event, `renderWithProviders`) — refs: none directly (enabler: AC-3.10 `maxLength` under real typing/paste cannot be shown with `fireEvent`; all FC tests need the providers; flagged, not scope creep, see plan Frontend components) — deps: none
  - touch: `frontend/package.json`, `frontend/pnpm-lock.yaml`, `frontend/src/test/setup.ts`, `frontend/src/test/renderWithProviders.tsx`
  - done when: `mise run frontend:test` passes (existing tests still green with `@testing-library/jest-dom/vitest` imported), `@testing-library/user-event` ^14 is in `devDependencies`, and `mise run frontend:lint` is clean with `src/test/renderWithProviders.tsx` present
- [x] T11: [frontend] Same-origin API wiring: Vite `/api` proxy and env values — refs: AC-3.5, AC-3.11 (indirect: lets the browser reach the API on `/`; real proxy-to-Tomcat smoke is verified in T20, the plan has no E2E level) — deps: none
  - touch: `frontend/vite.config.ts`, `mise.toml`
  - done when: `mise run frontend:build` passes; `mise env` (project root) prints `VITE_API_BASE_URL=/` and a non-`VITE_` `API_PROXY_TARGET=http://localhost:8080`; `frontend/vite.config.ts` defines `server.proxy` and `preview.proxy` for `/api` targeting `process.env.API_PROXY_TARGET ?? 'http://localhost:8080'`; `mise run frontend:test` still green. Root `mise.toml` is a shared file, see Overlap findings
- [x] T12: [frontend] Search client layer: `fetchJson`, response schema and types, URL builder, `searchProducts` — refs: AC-3.7, AC-3.10, AC-3.11, AC-4.7 — deps: none
  - touch: `frontend/src/utils/http.ts`, `frontend/src/utils/http.test.ts`, `frontend/src/features/product-search/types.ts`, `frontend/src/features/product-search/utils/searchProductsUrl.ts`, `frontend/src/features/product-search/utils/searchProducts.ts`, `frontend/src/features/product-search/utils/searchProducts.test.ts`
  - done when: `cd frontend && pnpm vitest run src/utils/http.test.ts src/features/product-search/utils/searchProducts.test.ts` passes (FU1: `buildSearchUrl('100% & #+é', 0, 20)` equals `/api/products/search?prefix=100%25+%26+%23%2B%C3%A9&page=0&size=20` and round-trips through `URL.searchParams`; the plan's 200 JSON example decodes; network failure, non-2xx, bad JSON -> typed errors; `SEARCH_PAGE_SIZE` 20, `PREFIX_MAX_LENGTH` 100, `SEARCH_DEBOUNCE_MS` 300 and the `SearchView`/`PaginationView` types are exported)
- [x] T13: [frontend] Pure `deriveSearchView` — refs: AC-3.2, AC-3.4, AC-3.6, AC-3.7, AC-3.8, AC-3.9, AC-4.1, AC-4.2, AC-4.5 — deps: T12
  - touch: `frontend/src/features/product-search/utils/deriveSearchView.ts`, `frontend/src/features/product-search/utils/deriveSearchView.test.ts`
  - done when: `cd frontend && pnpm vitest run src/features/product-search/utils/deriveSearchView.test.ts` passes (FU2: every rule 1-6 in plan order, precedence cases, placeholder pagination with `canPrevious = canNext = false`, `totalPages <= 1` -> no pagination, `term !== trimmedInput` -> loading with no items)
- [x] T14: [frontend] `useDebouncedSearchTerm` hook — refs: AC-3.3, AC-3.9 — deps: T12
  - touch: `frontend/src/features/product-search/hooks/useDebouncedSearchTerm.ts`, `frontend/src/features/product-search/hooks/useDebouncedSearchTerm.test.ts`
  - done when: `cd frontend && pnpm vitest run src/features/product-search/hooks/useDebouncedSearchTerm.test.ts` passes (FU3, fake timers: stable value only after 300 ms, nothing at 299 ms, intermediate values never emitted, immediate `''` on blank input, clear-then-retype-same-text waits a full 300 ms)
- [x] T15: [frontend] Query and composition hooks: `useProductSearchQuery`, `useProductSearch` — refs: AC-3.3, AC-3.7, AC-3.8, AC-3.9, AC-4.3, AC-4.4, AC-4.5, AC-4.6, AC-4.7 — deps: T10, T12, T13, T14
  - touch: `frontend/src/features/product-search/hooks/useProductSearchQuery.ts`, `frontend/src/features/product-search/hooks/useProductSearch.ts`, `frontend/src/features/product-search/hooks/useProductSearchQuery.test.tsx`, `frontend/src/features/product-search/hooks/useProductSearch.test.tsx`
  - done when: `cd frontend && pnpm vitest run src/features/product-search/hooks/useProductSearch` passes (stubbed `fetch`: query options `retry: false`, `gcTime: 0`, no refocus/reconnect refetch -> one call on a 400; the first render after a new term requests `page=0`, never `page=N` with the new term; clearing aborts the in-flight `signal`; next/previous/retry request the right page index; every call has `size=20`; a superseded response is never in `view`)
- [x] T16: [frontend] Presentational components: `SearchResults`, `SearchPagination`, `SearchStatus`, `SearchEmpty`, `SearchError` — refs: AC-3.4, AC-3.5, AC-3.6, AC-3.7, AC-4.1, AC-4.2, AC-4.5 — deps: T10, T12
  - touch: `frontend/src/features/product-search/components/SearchResults.tsx`, `frontend/src/features/product-search/components/SearchResults.test.tsx`, `frontend/src/features/product-search/components/SearchPagination.tsx`, `frontend/src/features/product-search/components/SearchPagination.test.tsx`, `frontend/src/features/product-search/components/SearchStatus.tsx`, `frontend/src/features/product-search/components/SearchStatus.test.tsx`, `frontend/src/features/product-search/components/SearchEmpty.tsx`, `frontend/src/features/product-search/components/SearchEmpty.test.tsx`, `frontend/src/features/product-search/components/SearchError.tsx`, `frontend/src/features/product-search/components/SearchError.test.tsx`
  - done when: `cd frontend && pnpm vitest run src/features/product-search/components/SearchResults.test.tsx src/features/product-search/components/SearchPagination.test.tsx src/features/product-search/components/SearchStatus.test.tsx src/features/product-search/components/SearchEmpty.test.tsx src/features/product-search/components/SearchError.test.tsx` passes (design copy verbatim: "45 products"/"1 product", `No products start with "xyz"` as a text node, `role=status` + `aria-busy=true` + "Searching…", `role=alert` + "Retry", `<nav aria-label="Search results pages">` with Previous / "Page X of Y" / Next in that order, disabled states, `break-words`)
- [x] T17: [frontend] A11y additions from design: `SearchAnnouncer` and `useResultsFocus` — refs: AC-3.5, AC-3.6, AC-4.3, AC-4.6 (no AC of their own: they make these ACs usable by keyboard and screen reader; flagged per design "Gaps and drift", not scope creep) — deps: T10, T12
  - touch: `frontend/src/features/product-search/components/SearchAnnouncer.tsx`, `frontend/src/features/product-search/components/SearchAnnouncer.test.tsx`, `frontend/src/features/product-search/hooks/useResultsFocus.ts`, `frontend/src/features/product-search/hooks/useResultsFocus.test.tsx`
  - done when: `cd frontend && pnpm vitest run src/features/product-search/components/SearchAnnouncer.test.tsx src/features/product-search/hooks/useResultsFocus.test.tsx` passes (announcer: persistent visually hidden node with `aria-live="polite"` and `aria-atomic="true"`, no `role`, text empty for idle/loading/error and `{n} products. Page {X} of {Y}.` / `1 product.` / the empty message otherwise, no element with `role="status"`; hook: `focus()` moves focus to the `tabIndex={-1}` results region and is a no-op when unmounted)
- [x] T18: [frontend] `ProductSearch` container wired end to end (FC1) — refs: AC-3.1, AC-3.2, AC-3.3, AC-3.4, AC-3.5, AC-3.6, AC-3.7, AC-3.8, AC-3.9, AC-3.10, AC-3.11, AC-4.1, AC-4.2, AC-4.3, AC-4.4, AC-4.5, AC-4.6, AC-4.7 — deps: T15, T16, T17
  - touch: `frontend/src/features/product-search/components/ProductSearch.tsx`, `frontend/src/features/product-search/components/ProductSearch.test.tsx`
  - done when: `cd frontend && pnpm vitest run src/features/product-search/components/ProductSearch.test.tsx` passes (every FC1 row of the plan's AC mapping with user-event, fake timers and controllable fetch deferreds, plus the design additions: focus lands on the results region after Next/Previous/Retry, announcer text per state, exactly one `role="status"` only while loading, always-mounted results region)
- [x] T19: [frontend] Replace the scaffold text on `/` with `<ProductSearch />` and update the route and page tests (FC2, FC3) — refs: AC-3.1 — deps: T18
  - touch: `frontend/src/features/home/HomePage.tsx`, `frontend/src/features/home/HomePage.test.tsx`, `frontend/src/lib/router.test.tsx`
  - done when: `cd frontend && pnpm vitest run src/features/home/HomePage.test.tsx src/lib/router.test.tsx` passes (scaffold placeholder absent, `getByRole('searchbox', { name: 'Search products by name' })` focusable by `user.tab()`, idle hint visible, `fetch` not called on render, route table exactly `['/']`) and `mise run frontend:build` passes

## Closing

- [ ] T20: [devops] Run every gate and the cross-stack smoke, then close the spec (status -> done) — refs: US-1, US-2, US-3, US-4 (closing task: verifies all 37 ACs, adds none; flagged as a gate task) — deps: T9, T11, T19
  - touch: `specs/20261203-product-name-prefix-search/*`, `.forge/runs/*`
  - done when: all gates green in this order: `mise run lint`, `mise run test`, `mise run backend:test:integration`, `mise run build`; backend coverage `mvn org.jacoco:jacoco-maven-plugin:0.8.15:prepare-agent test org.jacoco:jacoco-maven-plugin:0.8.15:report` >= 80% lines (generated jOOQ excluded) and frontend `pnpm vitest run --coverage` >= 80%; mutation gate >= 60% on changed lines (PIT backend, Stryker frontend); the scripted smoke passes (`mise run dev`, search `app` on `/` returns the seeded names through the Vite proxy, and `vite preview` proxies `/api` too); QE verdict PASS, `owasp-reviewer` pass (plan Security items 1-6) PASS, fresh `eval-report.md` passing, no drift; then `/wellforge:done 20261203` sets `status: done` in `spec.md` (never a hand-edit)

## Coverage

AC -> tasks (every AC has at least one task; T20 verifies all and is omitted below):

| AC | Tasks | AC | Tasks |
|---|---|---|---|
| AC-1.1 | T5, T8 | AC-3.1 | T18, T19 |
| AC-1.2 | T5, T8 | AC-3.2 | T13, T18 |
| AC-1.3 | T2, T5, T8 | AC-3.3 | T14, T15, T18 |
| AC-1.4 | T5, T8 | AC-3.4 | T13, T16, T18 |
| AC-1.5 | T2, T5, T8 | AC-3.5 | T11, T16, T17, T18 |
| AC-1.6 | T3, T6, T7, T8 | AC-3.6 | T13, T16, T17, T18 |
| AC-1.7 | T6, T8 | AC-3.7 | T12, T13, T15, T16, T18 |
| AC-1.8 | T5, T8 | AC-3.8 | T13, T15, T18 |
| AC-1.9 | T3, T8 | AC-3.9 | T13, T14, T15, T18 |
| AC-1.10 | T3, T8 | AC-3.10 | T12, T18 |
| AC-2.1 | T3, T8 | AC-3.11 | T8, T11, T12, T18 |
| AC-2.2 | T3, T8 | AC-4.1 | T13, T16, T18 |
| AC-2.3 | T3, T8 | AC-4.2 | T13, T16, T18 |
| AC-2.4 | T3, T8 | AC-4.3 | T15, T17, T18 |
| AC-2.5 | T3, T8 | AC-4.4 | T15, T18 |
| AC-2.6 | T3, T8 | AC-4.5 | T13, T15, T16, T18 |
| AC-2.7 | T6, T8 | AC-4.6 | T15, T17, T18 |
| AC-2.8 | T3, T7, T21, T8 | AC-4.7 | T12, T15, T18 |
| AC-2.9 | T4, T5, T7, T9 | | |

Tasks with no AC of their own (flagged, each justified in its line): T1 (build fix), T10 (test
infrastructure), T20 (closing gate). T2, T11 and T17 carry indirect refs, also stated in their lines.

## Overlap findings (touch lists, globs included)

| Shared path | Tasks | Resolution |
|---|---|---|
| `backend/pom.xml` | T1 (compile `src/main/java`), T2 (JaCoCo exclude) | Ordered: T2 `deps: T1` (declared). Different `<build>` sections, so the edge is only for scheduling. |
| `backend/src/main/resources/db/changelog/changes/*` | T2 only | No overlap inside the feature. Cross-feature numbering collision (plan R8) is covered by the glob. Another feature that also adds a `002-*` must be ordered against T2. |
| `mise.toml` (project root) | T11 only | No overlap inside the feature. **Shared file** with any other task or feature that edits root env/tasks; it is listed explicitly so the dispatcher serializes T11 against them. |
| `backend/src/test/kotlin/com/example/catalog/ModularityTest.kt` | T1 only | T3 and T7 only run it, they do not edit it. |
| `AbstractIntegrationTest.kt` | T8 only | T9 extends the class (read-only) and `deps: T8`. |
| `.../products/**` (api, dal, services, presentation) | T3, T5, T6, T7 | Disjoint sub-directories, plus a declared chain T3 -> T5 -> T6 -> T7 (each consumes the previous contract). `products/package-info.java` is T3 only. |
| `.../products/ProductSearchIT.kt`, `ProductSearchFailureIT.kt` | T8, T9 | Distinct files, ordered T9 `deps: T8` (shared IT base). |
| `GlobalExceptionHandler.kt` and its test | T4 only | T4 has `deps: none`, but T7 and T9 depend on it for the logging contract. |
| `backend/src/{main,test}/kotlin/com/example/catalog/common/web/*` | T4 (`GlobalExceptionHandler*`), T21 (`ApiErrorAttributes*`) | Distinct files named explicitly, so no `touch:` overlap; T21 `deps: T4` anyway (same package, same `{message}` shape). |
| `.../products/ProductSearchIT.kt` (run, not edited, by T21) | T8 (edits), T21 (runs the `%zz` probe) | Ordered T8 `deps: T21`. The file is T8's uncommitted work in progress; T21 must see it (same worktree, or after it is committed). |
| `frontend/package.json`, `frontend/pnpm-lock.yaml` | T10 only | T10 is the one task that touches dependencies, so the lockfile has one writer. |
| `frontend/src/features/product-search/types.ts` | T12 only | Later tasks import from it; if one needs a new type that is drift against T12, not an unplanned shared edit. Both `SearchView` and the constants are therefore created in T12. |
| `frontend/src/features/product-search/{utils,hooks,components}/*` | T12/T13 (utils), T14/T15/T17 (hooks), T16/T17/T18 (components) | Listed by explicit file name, not by directory glob, so the sets are disjoint. No barrel or index file exists. |
| `frontend/vite.config.ts` | T11 only | Disjoint from T10. T10 and T11 have no mutual edge and may run in parallel. |
| `specs/20261203-product-name-prefix-search/tasks.md` | every task (checkbox) | Shared-append file: checkboxes are set by the main loop after each task, not by agents, so there is no concurrent write. `decisions.md` is likewise main-loop only. |
| `specs/20261203-product-name-prefix-search/*` | T20 | After all other tasks via `deps`. |

Backend and frontend `touch:` sets are fully disjoint: no backend task edits root `mise.toml`.

## Notes

- Re-synced 2026-12-03 against plan amendments A1-A4 (backend-dev drift on T8, approved by the
  maintainer). A1 adds T21 (the next free ID; existing IDs and checked boxes are unchanged) and
  makes T8 depend on it. A2 (predicate with `COLLATE "C"` on both `LIKE` operands), A3 (jOOQ
  lower-case name rendering in `common/config/CommonConfiguration.kt`) and A4 (`mockk-jvm`) are
  already implemented in T5/T6 and get no task.

- `docs/adr/20261203-*.md` (the five ADR candidates from the plan) already exist in the working
  tree, untracked. They are not a task here: committing them, and the AGENTS.md index line the
  `adr-writer` appends, is the human's or the adr-writer's call, not a dev task.
- No task for the plan's "report the `package-info` build fix upstream to the template": it is
  not repo work.
- The plan's "spec reading to confirm" (code-point order for AC-1.5) is a plan-gate matter;
  T5 and T8 implement the approved reading.
- `ProductSearchPage.of` (ceil math) has no test file of its own in the plan; it is covered by
  BU4 in T6 and by BU1/T3 type construction.
