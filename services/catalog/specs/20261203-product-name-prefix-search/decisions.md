# Decisions — 20261203 product name prefix search

Agent `DECISIONS:` blocks, appended by the orchestrator verbatim in substance.

## Backend track (wellforge:backend-dev, T1–T7; T8 blocked) — 2026-12-03

- REINTERPRETATION: the LIKE predicate adds `COLLATE "C"` on the pattern side — `upper(name collate "und-x-icu") collate "C" like (upper(cast(? as text) collate "und-x-icu") collate "C") || '%' escape '\'` — because the plan's spelling fails on Postgres with "collation mismatch between explicit collations C and und-x-icu". Where: `ProductRepository.kt`. (Plan amendment pending at the drift gate.)
- REINTERPRETATION: BU3 asserts the binds in the order jOOQ renders them (`offset ? rows fetch next ? rows only`): prefix, offset, limit. Where: `ProductRepositoryTest`.
- REINTERPRETATION: the AC-2.8 leak check in `ProductSearchIT` uses a stack-frame regex (`\bat [\w.$]+\(`); the plan's literal `at ` substring would reject "prefix must be at most 100 characters".
- scope: `pom.xml` MockK artifact switched to `mockk-jvm` (`mockk` 1.13.14 is an empty stub jar) — outside T6's `touch:`.
- default: jOOQ names rendered in lower case (`Settings.withRenderNameCase`-style customizer in `CommonConfiguration.kt`), since H2-generated classes address `"PRODUCTS"`. Outside the plan.
- default: `ProductSearchPageTest` added in T3 (plan assigned `ProductSearchPage.of` to BU4 only).
- default: `ProductRepository` maps jOOQ's own `DataAccessException` to `DatabaseError`.
- default: ITs parse JSON with Jackson 3 (`tools.jackson`).
- ADR candidates: jOOQ lower-case name rendering for H2-generated classes; dual-collation LIKE spelling (extends ADR 20261203-case-insensitive-prefix-match-icu-upper).

## Frontend track (wellforge:frontend-dev, T10–T19) — 2026-12-03

- scope: added `frontend/src/test/fetchStub.ts` (deferred fetch stub + `searchPage` fixture helper), not in any `touch:` list; used by T15 and T18.
- REINTERPRETATION: `deriveSearchView` takes `page` but reads `pageIndex` from `data.page`, so placeholder data keeps its own label while the next page loads. (T13)
- REINTERPRETATION: the AC-3.3 timing test uses `fireEvent` + fake timers (user-event hangs under vitest fake timers); other tests use user-event with real timers, not fake timers as the plan says. (T18)
- assumption: the revisit-cache test asserts `isFetching` rather than `data === undefined` (gcTime: 0 removal lands one tick late); `gcTime: 0` is not isolated by any test. (T15)
- default: loading placeholder pagination comes from previous page data, shown only when `totalPages > 1`. (T13)
- default: `buildSearchUrl` takes an optional base defaulting to `config.apiBaseUrl`. (T12)
- default: results region is `<section aria-label="Search results" tabIndex={-1}>` (also a landmark). (T18)
- default: announcer empty during loading/error; empty message appears both visibly and in the announcer; tests scope queries to the results region. (T17, T18)

## Backend T21, T8, T9 (wellforge:backend-dev) — 2026-12-03

- default: `ApiErrorAttributes` matches on the `ERROR_STATUS_CODE` request attribute and a `/api` or `/api/` URI prefix after stripping the context path. Where: `ApiErrorAttributes.kt`.
- default: the override returns `MutableMap<String, Any?>`, as the Boot 4 `DefaultErrorAttributes` signature requires. Where: `ApiErrorAttributes.kt`.
- default: BU8 delegation cases assert key presence and `status`, not full maps (volatile `timestamp`). Where: `ApiErrorAttributesTest.kt`.
- assumption: BI2 asserts the log contains "Database error" and "products". Where: `ProductSearchFailureIT.kt`.
- scope: the `%zz` probe edit was committed with T8, not T21 (it is T8's file). Commits `146fa8f`, `4518471`.

## Security fix round 1 (wellforge:backend-dev) — 2026-12-03

- assumption: the `local` profile is activated only via `-Dspring-boot.run.profiles=local` on the backend `run`/`dev` mise tasks. Where: `backend/mise.toml`.
- scope: `LoggingConfigTest` reads the YAML files directly (no Spring context, unit lane).
- scope: control-character rejection in `parsePrefix` NOT implemented; it is a maintainer scope decision.

## Maintainer decisions — 2026-12-03 (after QE BLOCKED)

- Control characters in `prefix` (security residual): **out of scope**. Recorded as a follow-up bugfix; the spec is not reopened.
- AC-2.6: the architect reading is accepted. An undecodable query string (e.g. `%zz`) yields the generic `{"message":"Bad request"}` and names no parameter.
- ADRs: `docs/adr/20261203-jooq-lower-case-name-rendering.md` added; query-parameter ADR Risks updated.

## Follow-ups (not in this spec)

- bugfix: reject control characters in `prefix` with a 400 (security-review.md residual, F3).
- eval margin (eval-report.md): tests for `refetchOnReconnect: false` and the `previous()` guard on page 0; a triaged `mutation.json`; write the AC-2.6 reading into spec.md; move design.md out of draft.
- low: lazy-load `HomePage` (AGENTS.md rule, chunk-size warning); add a `favicon.ico`.
