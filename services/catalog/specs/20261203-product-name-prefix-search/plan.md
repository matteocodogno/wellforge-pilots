---
spec: 20261203
status: approved
approved: 2026-12-03
approved_by: maintainer
amended: 2026-12-03
amendment_approved_by: maintainer
---

# Plan: Product search by name prefix

All paths are relative to `services/catalog/`. Backend Kotlin paths abbreviate
`backend/src/main/kotlin/com/example/catalog/` as `K/` and the test root
`backend/src/test/kotlin/com/example/catalog/` as `KT/`.

## Architecture

### Shape in one paragraph

A new Spring Modulith application module, **`products`**, owns the `products` table and
exposes one capability: `ProductSearchApi.search(query)`. The HTTP edge
(`GET /api/products/search`) hands the three raw query-string values to
`ProductSearchQuery.parse`, one ordered pure function that validates them and returns
`Result<ProductSearchQuery>`. The service runs a count and a page query through a jOOQ
repository. The controller then folds the `Result` into `200 ProductSearchPage` or into
the existing `DomainError.toResponse()` `{ "message" }` body. Matching is done **in
Postgres** as `upper(name COLLATE "und-x-icu") COLLATE "C" LIKE (upper(<escaped prefix> COLLATE "und-x-icu") COLLATE "C") || '%'`
(the same key on both sides; spelling corrected by amendment A2), backed by an expression index
on the same key. The frontend adds a `product-search` feature
slice, rendered on the existing `/` route in place of the scaffold text (D5). It talks to the
API **same-origin**: a Vite proxy forwards `/api` in dev and preview, so no CORS is needed.

### Prerequisite: module declarations are not compiled today (blocker, found while planning)

`backend/src/main/java/com/example/catalog/common/package-info.java` declares
`@ApplicationModule(type = OPEN)`, but **no Java source is ever compiled**. The pom sets
`<sourceDirectory>src/main/kotlin</sourceDirectory>` (pom.xml:197), so maven-compiler-plugin
finds nothing (`target/maven-status/.../default-compile/inputFiles.lst` is empty). kotlinc
reads `src/main/java` (pom.xml:290-294) only to resolve symbols and emits no class for it,
and there is no `package-info.class` anywhere under `target/classes`. Modulith therefore sees
`common` as a closed module whose sub-packages `model/` and `web/` are internal. That has been
harmless only because no other module exists yet. The moment `products` imports
`common.model.Result`, `ModularityTest.modules should not have illegal dependencies` fails with
"depends on non-exposed type".

One more top-level package makes it worse:
- jOOQ generates into `com.example.catalog.dal.jooq` (pom.xml:366). `dal` is a direct
  sub-package of the base package, so Modulith treats it as **another module**, and `dal.jooq`
  is internal to it. `products` → `dal.jooq.tables.Products` is a second violation.

Fix, done as the first backend change:
1. Make `src/main/java` a compile source root for maven-compiler-plugin. Use
   `build-helper-maven-plugin:add-source` for `${project.basedir}/src/main/java`, or the
   compiler plugin's own `compileSourceRoots` if the pinned version allows it.
   **Done when:** `target/classes/com/example/catalog/common/package-info.class` exists after
   `mise run backend:build`.
2. Add `backend/src/main/java/com/example/catalog/dal/package-info.java` with
   `@ApplicationModule(type = OPEN, displayName = "Generated jOOQ schema")`. Generated code
   cannot carry annotations, and every module reaches its own tables through it. Table
   ownership stays the convention it already is in the skill: a module queries only its own
   tables.
3. Add `KT/ModularityTest` assertions that `common` and `dal` are open modules. Without them
   this regression is invisible again: a module declaration that silently does nothing looks
   exactly like one that works.

Rejected: moving module annotations to Kotlin `@PackageInfo` classes. AGENTS.md and the
`kotlin-springboot` skill both prescribe `package-info.java`, so the convention is right and
the build is what's broken. Fixing the build keeps every existing and future module honest.
If the compiler-plugin route fails for a reason not visible here, `@PackageInfo` is the
fallback, recorded as drift.

### Backend components (all new unless marked)

| Path | Role |
|---|---|
| `backend/src/main/java/com/example/catalog/products/package-info.java` | `@ApplicationModule` (closed) for `products` |
| `K/products/api/ModuleMetadata.kt` | `@PackageInfo @NamedInterface("api")` (skill rule) |
| `K/products/api/ProductSearchApi.kt` | `fun search(query: ProductSearchQuery): Result<ProductSearchPage>` |
| `K/products/api/dto/ProductSearchQuery.kt` | Smart constructor: `class ProductSearchQuery private constructor(val prefix: String, val page: Int, val size: Int)` with `companion fun parse(rawPrefix: String?, rawPage: String?, rawSize: String?): Result<ProductSearchQuery>` and `val offset: Long get() = page.toLong() * size`. Deliberately **not** a `data class`, so `copy()` cannot bypass validation. |
| `K/products/api/dto/ProductSearchPage.kt` | `data class ProductSearchPage(items: List<ProductSummary>, page: Int, size: Int, totalElements: Long, totalPages: Long)` plus `companion fun of(items, query, totalElements)` that computes `totalPages = ceil(total / size)` (0 when total is 0) |
| `K/products/api/dto/ProductSummary.kt` | `data class ProductSummary(val id: Long, val name: String)` |
| `K/products/dal/LikePattern.kt` | `internal fun escapeLikePattern(raw: String): String`. Escapes `\` → `\\` first, then `%` → `\%` and `_` → `\_`. Pure. |
| `K/products/dal/ProductRepository.kt` | `countByNamePrefix(prefix): Result<Long>` and `findByNamePrefix(prefix, limit: Int, offset: Long): Result<List<ProductSummary>>`, each inside `Result.catching`; maps records to `ProductSummary` inside `dal/` (skill rule: records never leave `dal/`) |
| `K/products/services/ProductSearchService.kt` | `@Service`, implements `ProductSearchApi`: `count.flatMap { total -> pageWithin(total) }.map { ProductSearchPage.of(...) }`. Skips the page query when `total == 0` or `offset >= total` (AC-1.7, AC-2.7). |
| `K/products/presentation/ProductSearchController.kt` | `@RestController @RequestMapping("/api/products")`, `@GetMapping("/search")`; three `@RequestParam(name = "...", required = false) String?` params; `ProductSearchQuery.parse(...).flatMap(api::search).fold({ ResponseEntity.ok(it) }, { it.toResponse() })` (the skill's controller pattern) |
| `K/common/web/GlobalExceptionHandler.kt` (**changed**) | `DomainError.toResponse()` now logs `DatabaseError`/`UnexpectedError` at `error` with their `cause` before returning `500 {"message":"Internal error"}`. The exception path (`handleDatabase` / `handleUnexpected`) already logs; the `Result` path did not, and AC-2.9 needs the failure logged. Logging lives in the one mapping function, so no controller can forget it. |
| `K/common/web/ApiErrorAttributes.kt` (**new, amendment A1**) | `@Component` extending Boot's `DefaultErrorAttributes`. On the `/error` dispatch of a request whose original URI is under `/api/` and whose status is 400, returns exactly `{"message":"Bad request"}`; everything else delegates to `super`. See "Container-level 400s under `/api`" below. |
| `K/common/config/CommonConfiguration.kt` (**changed, amendment A3**) | A `DefaultConfigurationCustomizer` bean applies `Settings.withCatalogDefaults()` = `withRenderNameCase(RenderNameCase.LOWER)` to the auto-configured `DSLContext` (tests that render SQL reuse the same extension). The generated classes come from the H2 mirror and name `"PRODUCTS"."NAME"`; the Postgres table is `products.name`. |
| `backend/src/main/resources/db/changelog/changes/002-create-products-postgres.sql` / `002-create-products-h2.sql` | Schema, see Data model |
| `backend/pom.xml` (**changed**) | compile `src/main/java` (above); JaCoCo excludes generated jOOQ (Test strategy, Coverage); MockK dependency is `io.mockk:mockk-jvm`, not `mockk` (amendment A4: the 1.13.14 `mockk` jar is an empty multiplatform stub) |

`ProductSearchApi` is kept although only this module's controller uses it today, and its
interface is as wide as the service. The skill requires an `api/` interface for every module,
and it is the seam a future module would use instead of `services/`. This is a convention, not
friction, so it is deliberately kept.

No `ProductsConfiguration.kt`. The skill lists one per module, but this module has no bean to
declare: component scanning registers the service, repository and controller. An empty
`@Configuration` would be a file with nothing in it.

**Interaction flow:**
```
GET /api/products/search?prefix=..&page=..&size=..
  → ProductSearchController (raw String? params; MVC cannot reject them, so no binding errors exist)
  → ProductSearchQuery.parse          — Failure(ValidationError("<param> ...")) → toResponse → 400 {message}
  → ProductSearchApi.search(query)    — ProductSearchService
      → ProductRepository.countByNamePrefix      (Result.catching → DatabaseError on SQL failure)
      → ProductRepository.findByNamePrefix       (skipped when total == 0 or offset >= total)
      → ProductSearchPage.of(items, query, total)
  → fold: Success → 200 ProductSearchPage | Failure → DomainError.toResponse() (logs 5xx) → 400/500 {message}

GET /api/**?<malformed %-sequence>   (e.g. prefix=%zz; amendment A1)
  → Tomcat cannot decode the query string → 400, before any controller code runs
  → error dispatch to /error (Spring Boot BasicErrorController)
  → ApiErrorAttributes: original URI under /api/ and status 400 → 400 {"message":"Bad request"}
```

**Why validation is one ordered parser over raw strings, not typed `@RequestParam Int` +
Bean Validation.** AC-2.6 requires the message to name the *first* invalid parameter in the
order `prefix`, `page`, `size`. With typed parameters, Spring converts arguments before any
validation runs. For `?prefix=&size=abc`, `size` would throw
`MethodArgumentTypeMismatchException` before the blank `prefix` is ever checked, so the
message would name `size` and AC-2.6 fails. Ordering would also depend on how Spring resolves
arguments, not on the spec. Binding all three as `String?` means MVC cannot produce a binding
error for this endpoint, and every rejection comes out of one `Result` chain
(`prefix.flatMap { page }.flatMap { size }`) that short-circuits in spec order. This also
leaves `spring-boot-starter-validation` unused, as it is today.
Rejected: typed params + `@Min`/`@Max` + new `@ExceptionHandler`s for
`MissingServletRequestParameterException`, `MethodArgumentTypeMismatchException` and
`HandlerMethodValidationException` in `GlobalExceptionHandler`. That violates AC-2.6 (see the
counter-example above). It would also change error behavior for every future endpoint as a side
effect of this feature. It stays available as a separate, deliberate decision (ADR candidate 3).

**Why the parser lives in `api/dto` behind a private constructor.** An invalid
`ProductSearchQuery` cannot be constructed anywhere, including by a future module calling
`ProductSearchApi`. The size bound (≤ 100) that keeps queries bounded is therefore a property
of the type, not of the HTTP edge. Defaults (`page` 0, `size` 20) live in the same function
(AC-1.10).

**Why `fold` + `toResponse()` and not `getOrThrow()` → `GlobalExceptionHandler`.** The skill
prescribes `fold` at the controller (`modulith-structure.md`, `error-handling.md`). Routing
typed errors through exceptions would make the `Result` decorative. The cost is the
`toResponse()` logging change above, which every future controller benefits from.

**Why two statements without a transaction.** Count and page are separate `SELECT`s, each in
autocommit and each inside `Result.catching`. Connection acquisition therefore also fails
*inside* `catching` and becomes a `DatabaseError`/`UnexpectedError` → 500 `Internal error`
(AC-2.9). A `@Transactional` service method would acquire its connection in the proxy, before
`catching`. When the database is down, that throws `CannotCreateTransactionException`, which
no handler maps. The result would be Spring Boot's default `/error` body
(`{timestamp,status,error,path}`), violating AC-2.9.
Rejected: (a) `@Transactional(readOnly, REPEATABLE_READ)`, for the reason just given.
(b) One statement, `count(*)` sub-select `LEFT JOIN LATERAL` page. It gives a consistent
snapshot but is harder to read and to unit-test, and nothing writes products in this feature
(D1), so the two statements cannot disagree. Revisit when an import or write feature lands
(Risks R10).

**Container-level 400s under `/api` (amendment A1; AC-2.8; R5 realised).** Tomcat 11 refuses a
query string with a malformed percent-sequence (`prefix=%zz`) with its own 400 when the
parameters are first parsed, so neither the controller nor `ProductSearchQuery.parse` runs. The
body is then rendered by Spring Boot's `/error` dispatch (`BasicErrorController` +
`ErrorAttributes`) as `{timestamp,status,error,path}`. The T8 probe observed exactly that, and it
breaks AC-2.8. Mechanism: one `ErrorAttributes` bean in `common/web`,
`ApiErrorAttributes : DefaultErrorAttributes`, overriding `getErrorAttributes(webRequest, options)`:
- it reads the original URI from `RequestDispatcher.ERROR_REQUEST_URI` (context path stripped)
  and the status from `RequestDispatcher.ERROR_STATUS_CODE`;
- URI equal to `/api` or starting with `/api/`, **and** status 400 → `mapOf("message" to "Bad request")`.
  The string is fixed: no exception message, no echo of the query string, no path;
- anything else → `super.getErrorAttributes(webRequest, options)`, unchanged.

`ErrorMvcAutoConfiguration` backs off its own `DefaultErrorAttributes` when an `ErrorAttributes`
bean exists (`@ConditionalOnMissingBean`). `BasicErrorController` takes the status from the
request, not from the map, so only the body changes. Extending `DefaultErrorAttributes` keeps its
`HandlerExceptionResolver` role (it records the exception for the error dispatch). Spring Boot 4
moved these types into its split modules (`org.springframework.boot.webmvc.error.*`; Boot 3 had
`org.springframework.boot.web.servlet.error.*`): confirm the package against the resolved jar.

Scope is deliberately narrow: status 400 only, `/api/**` only. 404/405 under `/api` and every
non-API path keep Spring's default body (API contracts lists them as unchanged). Any 400 that
reaches `/error` under `/api/**` gets this body, including a future MVC `sendError(400)`. That is
the `ErrorResponse(message)` shape every `common/web` mapping already returns, not a new rule;
status codes do not change. The message cannot name a parameter, because the container rejects
the whole query string before any parameter exists. AC-2.6 ("names the first invalid parameter")
is read as applying to parameters that decode: `prefix=%zz&size=abc` → `Bad request`. If the
maintainer reads AC-2.6 otherwise, that is a spec clarification.

Rejected: (a) a custom `ErrorController` replacing `BasicErrorController`. It would own `/error`
for the whole app, HTML included, to change one body. (b) `server.error.include-*` properties.
They can drop `message`/`exception`/`trace`/`errors`, but never `timestamp,status,error,path`.
(c) A servlet `Filter` that pre-validates percent-encoding. That is a second decoder that must
agree with Tomcat's forever (knowledge in two places). (d) An `@ExceptionHandler` in
`GlobalExceptionHandler`. The rejection is the container's, it may never pass through a handler,
and the ADR below names a shared framework-exception handler as the shape to avoid.

**Fit with ADR 20261203-query-parameters-parsed-as-domain-input: no contradiction.** The ADR
governs how *decodable* parameters are bound and validated: raw `String?`, one ordered parser,
no framework conversion or rejection ahead of the domain rules. `ApiErrorAttributes` binds
nothing, validates nothing and decides no order. It only shapes the body of a rejection that
happens before binding exists. The ADR's own Risks entry anticipates it ("customise the error
response for `/api/**` only ... a deliberate deviation to record"), and this amendment is that
record. Read the ADR's "no framework exception handler is added" as "no framework handler decides
parameter validity or error order". Normalising the body of a container rejection is outside it.

### Case-insensitive prefix match (the core decision, ADR candidate 1)

Predicate and ordering (jOOQ renders this; the shape is binding, the jOOQ spelling is not):
```sql
-- key(x) := upper(x COLLATE "und-x-icu") COLLATE "C"
SELECT id, name FROM products
WHERE  upper(name COLLATE "und-x-icu") COLLATE "C"
       LIKE (upper(CAST(:escapedPrefix AS text) COLLATE "und-x-icu") COLLATE "C") || '%' ESCAPE '\'
ORDER  BY upper(name COLLATE "und-x-icu") COLLATE "C", id
LIMIT  :size OFFSET :offset;

SELECT count(*) FROM products WHERE <same predicate>;
```
As `ProductRepository` renders it, verified on Postgres 16 (amendment A2):
`upper(name collate "und-x-icu") collate "C" like (upper(cast(? as text) collate "und-x-icu") collate "C") || '%' escape '\'`.
The pattern side needs its own `COLLATE "C"`. Without it, `upper(… COLLATE "und-x-icu")` carries
an explicit ICU collation through `||`, and Postgres rejects the `LIKE` with
`collation mismatch between explicit collations "C" and "und-x-icu"`. That was the original plan
spelling. jOOQ renders identifiers in lower case (A3); the generated classes otherwise address
`"PRODUCTS"`.
- **Escaping (AC-1.8):** the prefix is trimmed and validated, then `escapeLikePattern` runs in
  Kotlin, and the result is **bound** (never inlined) as the pattern's literal part. `upper()`
  leaves `\`, `%` and `_` unchanged, so folding after escaping is safe. The only wildcard in the
  pattern is the `'%'` that jOOQ appends as an inline literal.
- **Folding in the database, on both sides, with one function.** The name and the prefix go
  through the same `upper(… COLLATE "und-x-icu")`, so they cannot fold differently. JVM vs ICU
  case-mapping differences never enter the picture (AC-1.3: `APP`/`app`/`aPp` give identical
  lists, `ÉCLAIR`/`éCl` match `éclair`).
- **ICU root collation (`und-x-icu`), not the database default.** On a libc collation,
  `upper`/`lower` follow the cluster's `LC_CTYPE`. A cluster initialized with locale `C` (common
  on managed Postgres) case-maps **ASCII only**: `ÉCLAIR` would silently stop matching
  `éclair`, and no test would notice in an environment that happens to be `en_US.utf8`. Naming
  the collation makes D3 a property of the query, not of how someone ran `initdb`.
- **`upper`, not `lower`.** ICU `lower()` applies the context-sensitive Greek final-sigma rule:
  a prefix ending in `Σ` lowers to final `ς`, while the same letter inside a longer name lowers
  to `σ`. So `ΚΟΣ` would not match `Κοσμος`. `upper()` has no context-sensitive mappings in the
  root locale (`σ` and `ς` → `Σ`). It also maps `ß` → `SS` on both sides, which is still case
  ignoring and still does not fold accents (`é` → `É`, never `E`), so D3 holds.
- **`COLLATE "C"` on the folded key.** Postgres can turn `LIKE 'ABC%'` into a btree range scan
  only under a C (byte-order) collation. Both `LIKE` operands carry it: the pattern is the same
  key computed over the prefix (A2). The same key gives a deterministic, locale-independent
  sort for AC-1.5: code-point order of the upper-cased name, ties broken by `id`. One index
  serves the filter, the order, and `LIMIT`/`OFFSET`.

Rejected: `lower()` on the default collation (cluster-locale dependent; final sigma);
`citext` (extension, and it uses the default collation's `lower()`, the same dependency);
an application-maintained `name_folded` column (two sources of truth, and no write path exists
to maintain it); `pg_trgm` GIN (built for *contains* matching, which is a non-goal, and it
cannot serve the ordering); jOOQ `startsWithIgnoreCase` (renders `lower()` on the default
collation, with no control over either collation).

**Spec reading to confirm at the plan gate (not an amendment):** AC-1.5 says "ordered by name
ascending, compared ignoring letter case". This plan reads it as code-point order of the
case-folded name, not linguistic (dictionary) order. `APPLE PIE` sorts before
`APPLE WATCH`, but `ÉCLAIR` sorts after `ZEBRA` because `É` is U+00C9. Linguistic order would need a second, ICU-collated sort that the prefix
index cannot serve. If the maintainer means dictionary order, that is a spec clarification.

### Frontend components

Feature slice `frontend/src/features/product-search/` (feature-first, AGENTS.md). Names are a
starting inventory; the design stage (`/wellforge:design`, runs automatically for UI features)
may refine components and copy, not behavior.

| Path | Role |
|---|---|
| `src/utils/http.ts` | Effect HTTP helper per the skill's `effect-ts.md`: `fetchJson(url, signal): Effect<unknown, HttpError>` with `HttpError = NetworkError \| HttpStatusError{status} \| ParseError`. Any non-2xx is a failure (AC-3.7). Placed in `src/utils/` because the skill's architecture puts the HTTP layer there. |
| `src/features/product-search/types.ts` | Effect `Schema` for the response (`ProductSearchPageSchema`, `ProductSummarySchema`), derived types, `SearchView` union, constants `SEARCH_DEBOUNCE_MS = 300`, `SEARCH_PAGE_SIZE = 20`, `PREFIX_MAX_LENGTH = 100` |
| `src/features/product-search/utils/searchProductsUrl.ts` | `buildSearchUrl(prefix, page, size): string` = `${base}/api/products/search?${new URLSearchParams({prefix, page, size})}`, where `base = config.apiBaseUrl` with trailing `/` stripped. `URLSearchParams` does all encoding (AC-3.11). |
| `src/features/product-search/utils/searchProducts.ts` | `searchProducts(params, signal): Effect<ProductSearchPage, SearchError>`: `fetchJson` → `Schema.decodeUnknown`; a decode failure is an error state, never a crash |
| `src/features/product-search/utils/deriveSearchView.ts` | **Pure** state derivation (below); most UI ACs are unit-tested here |
| `src/features/product-search/hooks/useDebouncedSearchTerm.ts` | `(raw: string) => string`: the trimmed text once it has been stable for 300 ms; returns `''` **immediately** when the trimmed input is empty. Custom rather than Mantine's `useDebouncedValue`, which cannot reset to `''` synchronously. Without that reset, clear-then-retype-the-same-text fires a request with no 300 ms pause (AC-3.3, AC-3.9). |
| `src/features/product-search/hooks/useProductSearchQuery.ts` | TanStack `useQuery` with the per-query options below; `Effect.runPromise` only here (skill boundary rule) |
| `src/features/product-search/hooks/useProductSearch.ts` | Composes input state, debounce, page state, query and `deriveSearchView`; returns `{ input, setInput, view, next, previous, retry }` |
| `src/features/product-search/components/ProductSearch.tsx` | Container: Mantine `TextInput` (`type="search"`, label "Search products by name", `maxLength={100}`, idle hint as `description`), then renders by `view.kind` |
| `.../components/SearchResults.tsx` | Count ("45 products" / "1 product") + Mantine `List` of names in API order |
| `.../components/SearchPagination.tsx` | "Previous" / "Next" `Button`s + "Page X of Y". Mantine `Pagination` is **not** used: it renders page-number buttons, and jumping to an arbitrary page is a non-goal. |
| `.../components/SearchStatus.tsx` | Loading: `role="status"` + `aria-busy="true"` + Mantine `Loader` + "Searching…" text (AC-3.4) |
| `.../components/SearchEmpty.tsx` | `No products start with "<prefix>"` (AC-3.6) |
| `.../components/SearchError.tsx` | Mantine `Alert` "Something went wrong while searching." + `Button` "Retry" (AC-3.7). The server's message is **not** displayed. |
| `src/features/home/HomePage.tsx` (**changed**) | Replace the scaffold `<Text>` (HomePage.tsx:7-9) with `<ProductSearch />` under the existing `Title` (D5) |
| `vite.config.ts` (**changed**) | `server.proxy` and `preview.proxy`: `'/api' → process.env.API_PROXY_TARGET ?? 'http://localhost:8080'` |
| `mise.toml` (root, **changed**) | `VITE_API_BASE_URL = "/"` (same origin; was `http://localhost:8080`); new non-`VITE_` `API_PROXY_TARGET = "http://localhost:8080"`, read only by `vite.config.ts` in Node, never inlined into the bundle |
| `src/test/setup.ts` (**changed**) | `import '@testing-library/jest-dom/vitest'` (installed, never imported) |
| `src/test/renderWithProviders.tsx` (new, test-only) | Mantine + a fresh `QueryClient` per test |
| `package.json` (**changed**) | devDependency `@testing-library/user-event` ^14. It is absent today, and AC-3.10 (`maxLength` under real typing and paste) cannot be shown with `fireEvent`. |

**Query options, set per query in `useProductSearchQuery` (not in the shared client).** The
shared `src/lib/queryClient.ts` defaults (`retry: 2`, `staleTime` 5 min) contradict the spec
three ways:
1. `retry: 2` sends three requests for a failing search and delays the error state by about 3 s
   (AC-3.3 "exactly one request", AC-3.7).
2. The cache answers a revisited prefix or page without a request and without a loading state
   (AC-3.3, AC-4.3).
3. Window-focus refetch flashes loading unprompted.

So the search query sets `retry: false`, `gcTime: 0`, `refetchOnWindowFocus: false` and
`refetchOnReconnect: false`, with `enabled: term !== ''` and
`queryKey: ['products', 'search', { prefix: term, page, size: 20 }]`.
`queryFn: ({ signal }) => Effect.runPromise(searchProducts({ prefix, page, size }, signal))`:
TanStack aborts the superseded request via `signal`.
`placeholderData: (prev, prevQuery) => same prefix ? prev : undefined` keeps the previous
page's `totalPages`, so pagination controls stay visible but disabled while a page loads
(AC-4.5). The view never shows placeholder *items* (below). The shared client stays unchanged
for future features. Rejected: changing `queryClient.ts` defaults (a global effect on other
features to fix one), and keeping the cache (it violates AC-3.3/AC-4.3 as written).

**`deriveSearchView` rules, in order (pure, exhaustive):**
```ts
type SearchView =
  | { kind: 'idle' }
  | { kind: 'loading'; pagination: PaginationView | null }
  | { kind: 'error' }
  | { kind: 'empty'; prefix: string }
  | { kind: 'results'; items: readonly ProductSummary[]; totalElements: number; pagination: PaginationView | null }
type PaginationView = { pageIndex: number; totalPages: number; canPrevious: boolean; canNext: boolean }
// inputs: trimmedInput, term (debounced), page, query {isFetching, isError, isPlaceholderData, data}
```
1. `trimmedInput === ''` → `idle` (AC-3.2, AC-3.9; immediate, independent of debounce or in-flight state)
2. `term !== trimmedInput` (debounce pending) → `loading`, pagination `null`. *Nothing* is
   shown for older text, so what is displayed always corresponds to the current input (AC-3.8,
   strict reading).
3. `isFetching || isPlaceholderData` → `loading`; pagination from placeholder data with
   `canPrevious = canNext = false` (AC-3.4, AC-4.3, AC-4.5); Retry-refetch lands here too (AC-3.7)
4. `isError` → `error` (no items; AC-3.7)
5. `data.items.length === 0` → `empty` (AC-3.6)
6. otherwise `results`; `pagination = totalPages > 1 ? {…} : null` (AC-4.1, AC-4.2)

**Page state without a reset effect:** `useState<{ term: string; page: number }>`. The
effective `page = state.term === term ? state.page : 0`, and next/previous store
`{ term, page ± 1 }`. A new term therefore requests page 0 **on the first render** (AC-4.4).
A `useEffect` reset would render once with the old page index and send `page=N` for the new
prefix.

**Effective term:** `term = trimmedInput === '' ? '' : debounced`. Clearing switches the query
key to the disabled `''` key in the same render. The in-flight query loses its observer and
TanStack aborts it via `signal`. The pending debounce is discarded by the hook's reset
(AC-3.9).

**How the browser reaches the API (ADR candidate 2).** Same origin. `config.apiBaseUrl`
(`src/config.ts`, used for the first time) becomes `"/"`, and the Vite dev server and
`vite preview` proxy `/api/*` to the backend. In a deployment, the same `/api` path is
expected to be routed to the backend by whatever serves the bundle. That deployment is out of
this spec's scope (Risks R7). An absolute `VITE_API_BASE_URL` remains possible and the URL
builder handles it, but then the backend would need CORS, which this feature does not add.
Rejected: a backend CORS allow-list (`WebMvcConfigurer.addCorsMappings` + an allowed-origins
property). It adds a cross-origin surface and a production-vs-dev configuration split to
secure, for a problem a same-origin path does not have.

Not changed, deliberately:
- `src/lib/router.ts` keeps its static `HomePage` import. AGENTS.md says lazy-load every page;
  that existing deviation is not this spec's scope, and no new route is added (D5).
- No React Hook Form. The skill's form rule targets submitted, validated forms. This is a
  single unsubmitted search box whose only constraint is `maxLength`.

### Existing ADRs

None in this project (`docs/adr/` does not exist). `docs/adr/20260920-per-worktree-databases.md`,
cited by `mise.toml`, `docker-compose.yml` and `AbstractIntegrationTest.kt`, lives in the
wellforge repo. This plan keeps its rule: integration tests use the Testcontainers database only.
No `groma/` map exists in the project.

## Data model

New table `products`, owned by module `products`. Two files, per the dual-DBMS convention
(skill `liquibase-migrations.md`). `includeAll` loads them alphabetically after the `001-init-*`
placeholders.

`backend/src/main/resources/db/changelog/changes/002-create-products-postgres.sql`
```sql
--liquibase formatted sql

--changeset catalog:002-create-products dbms:postgresql
CREATE TABLE products (
    id   BIGSERIAL PRIMARY KEY,
    name TEXT      NOT NULL,
    CONSTRAINT products_name_length CHECK (char_length(name) BETWEEN 1 AND 500)
);
--rollback DROP TABLE products;

--changeset catalog:002-create-products-name-prefix-index dbms:postgresql
-- Serves the case-insensitive prefix filter AND the result order of product search
-- (specs/20261203-product-name-prefix-search/plan.md). The expression must stay
-- byte-identical to the query's, or the planner will not match it.
CREATE INDEX products_name_prefix_idx
    ON products ((upper(name COLLATE "und-x-icu")) COLLATE "C", id);
--rollback DROP INDEX products_name_prefix_idx;
```

`backend/src/main/resources/db/changelog/changes/002-create-products-h2.sql` (jOOQ codegen only)
```sql
--liquibase formatted sql

--changeset catalog:002-create-products dbms:h2
CREATE TABLE products (
    id   BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(500) NOT NULL,
    CONSTRAINT products_name_length CHECK (CHAR_LENGTH(name) BETWEEN 1 AND 500)
);
--rollback DROP TABLE products;
```
- The index has **no H2 mirror**. H2 has neither ICU collations nor this expression-index
  syntax, and codegen does not need indexes. A Postgres-only changeset is exactly what `dbms:`
  is for.
- **Name length 1..500 is a technical bound, not a product rule.** A btree entry is limited to
  about 2.7 kB. 500 characters × 4 bytes of UTF-8, plus `id`, stays under that, so an
  over-long name fails at insert with a clear constraint name and not inside the index. There is
  no write path in this feature (D1), so nothing user-facing changes. Recorded so the import
  feature sees it.
- `id` is `BIGSERIAL` (skill example), so jOOQ maps it to `Long` and JSON carries it as a number.
- Then run `mise run backend:generate`, which produces `com.example.catalog.dal.jooq.tables.Products`
  and `ProductsRecord`. Never edited by hand.
- No seed data (D1 makes it optional). Tests insert their own rows via `DSLContext` and
  `TRUNCATE products RESTART IDENTITY` before each test.

## API contracts

### `GET /api/products/search`

| Query param | Type on the wire | Required | Default | Rule (checked in this order; the first failure wins) |
|---|---|---|---|---|
| `prefix` | string | yes | — | Trimmed with Kotlin `String.trim()`. Absent → `prefix is required`. Empty after trim → `prefix must not be blank`. Longer than 100 UTF-16 code units after trim → `prefix must be at most 100 characters`. Contains U+0000 → `prefix contains an unsupported character` (Postgres cannot bind NUL in text; without this rule it would be a 500). |
| `page` | ASCII decimal integer `^-?[0-9]+$` | no | `0` | Absent or empty → default. Non-matching, outside `Int`, or `< 0` → `page must be a non-negative integer` |
| `size` | ASCII decimal integer `^-?[0-9]+$` | no | `20` | Absent or empty → default. Non-matching, outside `Int`, or outside `1..100` → `size must be an integer between 1 and 100` |

Error messages are exact strings, so tests assert them verbatim. Each starts with the
parameter's name (AC-2.1–2.6), and none echoes the submitted value (AC-2.8: no reflection of
input). Length is measured in UTF-16 code units on purpose: that is what HTML `maxLength`
counts, so the UI cannot produce a prefix the API rejects (AC-3.10). Repeated parameters
(`?prefix=a&prefix=b`) are joined by Spring with `,` into `"a,b"`. That is undefined by the
spec and accepted as is.

**200** `Content-Type: application/json`
```json
{
  "items": [ { "id": 12, "name": "apple pie" }, { "id": 7, "name": "Apple Watch" } ],
  "page": 0,
  "size": 20,
  "totalElements": 2,
  "totalPages": 1
}
```
| Field | Type | Nullability | Meaning |
|---|---|---|---|
| `items` | array of `{ "id": integer (int64), "name": string }` | never null; `[]` when no match or past the last page | Ordered by `upper(name)` in code-point order, then `id` ascending (AC-1.5) |
| `page` | integer ≥ 0 | never null | Page applied (echoes the default when omitted) |
| `size` | integer 1..100 | never null | Size applied (echoes the default when omitted) |
| `totalElements` | integer (int64) ≥ 0 | never null | All matches across pages |
| `totalPages` | integer (int64) ≥ 0 | never null | `ceil(totalElements / size)`; `0` when `totalElements` is `0` |

No other fields. A page past the end is `200` with `items: []` and the real totals (AC-2.7).

**400** `{ "message": "<one of the exact strings above>" }`: only this key (AC-2.8).

**400** `{ "message": "Bad request" }`: only this key (AC-2.8, amendment A1), when the servlet
container cannot decode the query string (malformed percent-encoding, e.g. `prefix=%zz`). The
request is rejected before the controller runs, so no parameter rule applies and none is named.

**500** `{ "message": "Internal error" }`: for any database or unexpected failure. The cause is
logged at `error` with its stack trace and never returned (AC-2.9).

Not part of this contract (Spring defaults, unchanged): other methods → 405, other paths → 404.
Their bodies stay Spring's default; only 400s under `/api/**` are reshaped (A1).

### Cross-stack contract fixtures (pinned in tests on both sides)

- Request: the frontend's `buildSearchUrl('100% & #+é', 0, 20)` must produce
  `/api/products/search?prefix=100%25+%26+%23%2B%C3%A9&page=0&size=20`. The backend IT sends
  **that exact raw string** over real HTTP and must find the product named `100% & #+é Special`
  (AC-3.11, both halves).
- Response: the JSON in the 200 example above is used verbatim as a frontend `Schema` decode
  fixture.

## Test strategy

### Levels and files

| Id | Level / lane | File | Proves |
|---|---|---|---|
| BU1 | unit (surefire) | `KT/products/api/dto/ProductSearchQueryTest.kt` | parse: defaults, trim, bounds, exact messages, first-failure ordering |
| BU2 | unit | `KT/products/dal/LikePatternTest.kt` | escaping table, including `\` before `%`/`_` |
| BU3 | unit | `KT/products/dal/ProductRepositoryTest.kt` | jOOQ `MockDataProvider`/`MockConnection` (POSTGRES dialect). The rendered SQL contains the ICU `upper(... collate "und-x-icu")` on both sides, `collate "C"` on both `LIKE` operands (A2), `like ... escape '\'` and `order by <key>, id`; the binds are the escaped prefix, limit and offset. Row → `ProductSummary` mapping. `DataAccessException` → `DatabaseError`. |
| BU4 | unit | `KT/products/services/ProductSearchServiceTest.kt` (MockK repo) | `totalPages` math; page query skipped at `total == 0` and `offset >= total`; failures propagate unchanged |
| BU5 | unit | `KT/products/presentation/ProductSearchControllerTest.kt` (plain object, MockK `ProductSearchApi`) | fold → 200 body / 400 `{message}` / 500 `Internal error` |
| BU6 | unit | `KT/common/web/GlobalExceptionHandlerTest.kt` (extended) | `toResponse()` logs 5xx with the cause (`OutputCaptureExtension`), returns the generic body |
| BU7 | unit | `KT/ModularityTest.kt` (extended) | `products` has no illegal dependencies; `common` and `dal` are OPEN (the prerequisite) |
| BU8 | unit | `KT/common/web/ApiErrorAttributesTest.kt` (amendment A1) | `MockHttpServletRequest` in a `ServletWebRequest`, with the error-dispatch attributes set. (a) URI `/api/products/search`, status 400, and an `ERROR_EXCEPTION`/`ERROR_MESSAGE` whose text contains `org.apache`, `select` and `%zz` → the map is exactly `{"message":"Bad request"}`. (b) URI `/api`, 400 → same. (c) `/api/products/search` with 404 and with 500 → delegated (keys include `timestamp`, `status`, `error`, `path`). (d) `/` and `/apix/x` with 400 → delegated. (e) context path `/ctx`, URI `/ctx/api/x`, 400 → matched. |
| BI1 | integration (failsafe, Testcontainers `postgres:16-alpine`) | `KT/products/ProductSearchIT.kt` | End to end over **real HTTP** (`webEnvironment = RANDOM_PORT`, JDK `HttpClient`, raw URIs, so Tomcat's own query decoding is under test). The `prefix=%zz` probe asserts the exact body `{"message":"Bad request"}` (A1). Also an `EXPLAIN` with `enable_seqscan = off` showing `products_name_prefix_idx` is usable by the search statement. |
| BI2 | integration | `KT/products/ProductSearchFailureIT.kt` | Real SQL failure: `ALTER TABLE products RENAME TO products_offline` → endpoint → 500 `{"message":"Internal error"}`; the log (`OutputCaptureExtension`) contains `products` / the SQL error, and the body does not. Renamed back in `@AfterEach`. Failsafe runs classes sequentially, so no other IT sees the rename. |
| FU1 | unit (Vitest) | `frontend/src/features/product-search/utils/searchProducts.test.ts` | URL building and encoding (fixture above); non-2xx / network / bad JSON → typed error; Schema decode of the 200 fixture |
| FU2 | unit | `.../utils/deriveSearchView.test.ts` | every rule of `deriveSearchView`, including precedence |
| FU3 | unit | `.../hooks/useDebouncedSearchTerm.test.ts` (fake timers) | 300 ms settle; immediate `''` on clear |
| FC1 | component (Vitest + RTL + user-event, fake timers, stubbed `fetch` returning controllable deferreds) | `.../components/ProductSearch.test.tsx` | the slice wired together, every UI AC below |
| FC2 | component | `frontend/src/features/home/HomePage.test.tsx` (changed: wrap in providers) | placeholder gone, labelled input present, no request on render |
| FC3 | component | `frontend/src/lib/router.test.tsx` (changed: add `QueryClientProvider`, now required by `HomePage`) | `/` renders; the route table is exactly `['/']` (D5) |

`AbstractIntegrationTest` moves to `webEnvironment = RANDOM_PORT`. It is a one-line change;
`DatabaseIsolationIT` is unaffected. MockMvc was rejected for BI1: it does not run Tomcat's
query-string decoding (`+` as space, malformed `%` sequences), and that decoding is exactly
what AC-1.9, AC-2.8 and AC-3.11 depend on.

**No browser E2E level.** The project has no E2E runner, and adding Playwright for one search
box is out of proportion. The seam it would cover (browser → proxy → Tomcat → JSON → UI) is
covered piecewise: the shared request and response fixtures pin both sides of the contract, and
BI1 runs real HTTP. The residual gap (the Vite proxy wiring) gets a scripted manual smoke check
at QE: `mise run dev`, then search on `/`.

### AC → test mapping (total: 37/37)

| AC | Level | Test(s) | What proves it |
|---|---|---|---|
| AC-1.1 | integration | BI1 `prefix=app` | Seed "Apple Watch", "apple pie", "Pineapple" → 200, names exactly `["apple pie","Apple Watch"]` |
| AC-1.2 | integration | BI1 | `prefix=Apple+Watch` and `prefix=apple+watch` each contain "Apple Watch" |
| AC-1.3 | integration + unit | BI1; BU3 | `APP`/`app`/`aPp` → identical `items` lists (same order); `ÉCLAIR`, `éCl` → "éclair"; `eclair` → not "éclair". Decision pins: `ΚΟΣ` → "Κοσμος" (final-sigma case). BU3: the SQL uses the ICU collation on both sides. |
| AC-1.4 | integration | BI1 | `prefix=apple` → no "Pineapple" |
| AC-1.5 | integration + unit | BI1; BU3 | Seed "Apple"(id1), "apple"(id2), "APPLE"(id3), "apple pie", "Apricot"; with `size=2`, walking all pages gives a concatenation equal to the full expected order (ties by id), with no duplicates and no gaps; two identical calls are equal. BU3: the ORDER BY is the key then `id`. |
| AC-1.6 | integration + unit | BI1; BU4 | Body keys exactly `{items,page,size,totalElements,totalPages}`, item keys exactly `{id,name}`; page/size echo both defaults and explicit values; `totalElements` = all matches. BU4: `ceil` math at 1, 20, 21, 45. |
| AC-1.7 | integration + unit | BI1; BU4 | Empty table and non-matching prefix → 200, `items: []`, `0`, `0`. BU4: page query not called. |
| AC-1.8 | unit + integration | BU2; BI1 | BU2: `100%`→`100\%`, `a_`→`a\_`, `a\`→`a\\`, `\%`→`\\\%`. BI1: `100%` → only "100% Cotton" (not "100 Cotton"); `a_` → "a_c" not "abc"; `a\` → "a\b" not "ab". |
| AC-1.9 | unit + integration | BU1; BI1 | BU1: `"  apple  "` → `"apple"`. BI1: `prefix=%20%20apple%20%20` → "Apple Watch"; `apple w` → "Apple Watch"; `applew` and `apple  w` → not. |
| AC-1.10 | integration + unit | BI1; BU1 | 45 seeded matches, no page/size → `page 0, size 20`, 20 items, `45`, `3`. BU1: defaults. |
| AC-2.1 | unit + integration | BU1; BI1 | No `prefix` → 400 `{"message":"prefix is required"}` |
| AC-2.2 | unit + integration | BU1; BI1 | `prefix=` and `prefix=%20%20%20` → 400 `prefix must not be blank`; body has no `items` key |
| AC-2.3 | unit + integration | BU1; BI1 | 100 chars (also with surrounding spaces, raw > 100) → 200; 101 → 400 naming `prefix`; `a` → 200 |
| AC-2.4 | unit + integration | BU1; BI1 | `size` 1, 100 → 200; 0, -1, 101, `abc`, `2.5` → 400 `size must be an integer between 1 and 100` |
| AC-2.5 | unit + integration | BU1; BI1 | `page=0` → 200; `-1`, `abc` → 400 `page must be a non-negative integer` |
| AC-2.6 | unit + integration | BU1; BI1 | BU1 matrix: (blank prefix, page=abc, size=0) → prefix; (ok, page=-1, size=abc) → page; (missing, size=abc) → prefix. BI1: `prefix=&size=abc` → 400 naming `prefix` (the case typed binding gets wrong); no combination yields 200 or 500. |
| AC-2.7 | integration + unit | BI1; BU4 | 45 matches, `size=20&page=3` → 200, `items: []`, `page 3`, `45`, `3`. BU4: page query skipped. |
| AC-2.8 | integration + unit | BI1; BU5; BU8 | Every 400 in BI1 is checked by one helper: body is a JSON object with exactly the key `message`, and the message contains none of `Exception`, `org.`, `java.`, `SQL`, `select`, `at `. Plus a probe with malformed encoding `prefix=%zz` → 400, body exactly `{"message":"Bad request"}` (R5 realised, A1). BU8: that body for 400s under `/api/**` only, the fixed string even when the exception text holds class names or SQL. |
| AC-2.9 | integration + unit | BI2; BU3; BU5; BU6 | BI2: real failure → 500 body exactly `{"message":"Internal error"}`, cause in captured log, not in body. BU3: SQL exception → `DatabaseError`. BU5: 500 mapping. BU6: `toResponse` logs the cause. |
| AC-3.1 | component | FC2; FC3 | Scaffold text absent; `getByRole('searchbox', { name: 'Search products by name' })`; `user.tab()` focuses it; idle hint visible; `fetch` not called. FC3: route paths `['/']`. |
| AC-3.2 | component + unit | FC1; FU2 | Type `"   "`, advance 1 s → `fetch` not called; hint shown; no status, alert, list or empty text |
| AC-3.3 | component + unit | FC1; FU3 | Type `a`,`p`,`p` 100 ms apart; at +299 ms after the last key 0 calls; at +300 ms exactly 1 call with `prefix=app`; no call ever has `a` or `ap`. A 400 response still produces exactly 1 call (proves `retry: false`). |
| AC-3.4 | component + unit | FC1; FU2 | While the deferred fetch is pending: `role=status` with `aria-busy=true` present; no list, empty text or alert |
| AC-3.5 | component | FC1 | `listitem` texts equal the stubbed order; "45 products" (and "1 product") |
| AC-3.6 | component | FC1 | Empty page 0 → `No products start with "xyz"`; no Previous or Next button |
| AC-3.7 | component + unit | FC1; FU1 | Three cases (rejected fetch, 400, 500): alert + "Retry", earlier results gone. Clicking Retry → a second call with the identical URL and loading shown. FU1: non-2xx → `HttpStatusError`. |
| AC-3.8 | component + unit | FC1; FU2 | Deferreds: type `ap`, settle, then `apple`, settle. Resolve `apple` then `ap` → only `apple` results ever rendered. Variant: resolve `ap` while `apple` is pending → still loading, `ap` items never rendered. FU2: `term !== input` → loading. |
| AC-3.9 | component + unit | FC1; FU3 | (a) Results shown, clear → idle at once. (b) Type, then clear within 300 ms → no call ever. (c) Clear during in-flight → idle, the request's `signal.aborted === true`, and a late resolve renders nothing. Also via backspace to whitespace. |
| AC-3.10 | component | FC1 | Input has `maxLength=100`; `user.type` of 101 chars → value length 100; `user.paste` of 150 → 100 |
| AC-3.11 | unit + component + integration | FU1; FC1; BI1 | FU1: the raw-URL fixture string exactly, and `URL.searchParams.get('prefix')` round-trips `100% & #+é`. FC1: typing it shows the stubbed "100% & #+é Special". BI1: the same raw string through Tomcat finds that product. |
| AC-4.1 | component + unit | FC1; FU2 | `totalPages 3` → Previous, Next, "Page 1 of 3"; `totalPages 1` → no controls |
| AC-4.2 | component | FC1 | Page 1 → Previous disabled; page 3 of 3 → Next disabled |
| AC-4.3 | component | FC1 | Next → call with same prefix and `page=1`, loading shown until resolve, then "Page 2 of 3"; Previous → a **new** call with `page=0` (not served from cache) with loading |
| AC-4.4 | component | FC1 | On page 2, type more → after debounce the call has `page=0`; display "Page 1 of N"; no call ever pairs the new prefix with `page=1` |
| AC-4.5 | component + unit | FC1; FU2 | During a pending page request both buttons are disabled; clicking does not add calls |
| AC-4.6 | component | FC1 | Next → 500 → Retry → the call repeats with `page=1` |
| AC-4.7 | component + unit | FC1; FU1 | Every recorded call has `size=20`; no control in the DOM can change the size |

No AC is unmappable. Every AC has at least one test that fails if the AC is violated. The
weakest are the AC-1.x rows, whose unit rows only pin SQL shape; their integration rows carry
the semantics.

### Coverage approach (80% line gate, production)

- **The JVM gate measures the unit lane only.** It runs
  `jacoco:prepare-agent test jacoco:report` by coordinates (pom.xml:200-208), so
  failsafe/Testcontainers runs (BI1, BI2) do not count. Every hand-written backend class
  therefore has a unit test: BU1–BU6, plus BU8 for `ApiErrorAttributes` (A1). The repository counts too, via jOOQ's `MockDataProvider`
  (BU3). BU3 also checks rendering (escape, collations, order), which is not padding.
- **Exclude generated jOOQ from JaCoCo.** Add `<exclude>**/catalog/dal/jooq/**</exclude>` next
  to the existing `**/common/model/Result*` exclude (pom.xml:214-216), with a comment in the
  same style. The first table makes codegen emit `Keys`, `Public`, `DefaultCatalog`,
  `Products` and `ProductsRecord` (setters, getters, `into`/`from`, ...). Most of that code is
  never called, and it would count as missed lines on every future schema change. A test that
  calls generated getters to lift a number is a test that cannot fail. This changes what is
  measured, not the threshold. ADR candidate 5.
- **Frontend:** `vitest.config.ts` already scopes coverage to `src/**/*.{ts,tsx}` minus tests,
  setup and `main.tsx`, so no config change is needed. Logic sits in pure functions (FU1–FU3),
  and every component is rendered by FC1/FC2.
- **Measure before calling it done:** backend
  `mvn org.jacoco:jacoco-maven-plugin:0.8.15:prepare-agent test org.jacoco:jacoco-maven-plugin:0.8.15:report`,
  read `target/site/jacoco/index.html`. Frontend `pnpm vitest run --coverage`.
- **Mutation gate** (production, ≥ 60% on changed lines: PIT backend, Stryker frontend): the
  pure units (BU1, BU2, BU4, FU1, FU2) assert exact values and messages, so boundary mutants
  (`<` vs `<=` at 100 and 1, `page ± 1`, `totalPages` rounding) are killed.

## Risks

| # | Risk | Early check / mitigation |
|---|---|---|
| R1 | **ICU collation `und-x-icu` is missing** in an image (compose `postgres:16`, tests `postgres:16-alpine`, or prod), so migration 002 fails. | The first IT run applies the migration, so a missing collation fails the whole lane on day 1. Both official images are built `--with-icu`. **Fallback, if prod lacks ICU:** drop the explicit collation and require a UTF-8 libc `LC_CTYPE` (documented); AC-1.3's IT still guards it. |
| R2 | **ICU library upgrade changes case mappings** → the expression index is stale for affected rows. | Postgres warns on a collation version mismatch; ops runs `REINDEX INDEX products_name_prefix_idx` and `ALTER COLLATION ... REFRESH VERSION`. Recorded in ADR candidate 1. |
| R3 | **Index not used** (the query expression drifts from the index expression, or a generic prepared-statement plan cannot extract the LIKE prefix), so the D4 target is missed. The target is non-binding. | BI1's `EXPLAIN` with `enable_seqscan = off` fails if the index is unusable for the statement jOOQ renders. Custom plans fold the bound prefix into a constant; a generic plan costs more than the custom index plan, so Postgres keeps the custom one. At 100k rows even a sequential scan is tens of ms. |
| R4 | **The `package-info` prerequisite turns out larger than one pom change.** | It is the first backend task, done when `package-info.class` exists and BU7 passes. Fallback: `@PackageInfo` Kotlin classes, recorded as drift. |
| R5 | **Realised, mitigated by T21.** Tomcat 11 rejects malformed percent-encoding (`prefix=%zz`) with its own 400 before Spring runs. The T8 probe received Spring Boot's `/error` body (`timestamp,status,error,path`), which breaks AC-2.8 ("any 400"). | T21 adds `ApiErrorAttributes` in `common/web`: 400s under `/api/**` return exactly `{"message":"Bad request"}` (Architecture, "Container-level 400s under `/api`"). BU8 pins the scoping; the BI1 `%zz` probe pins the real-HTTP body. Residual: the message cannot name a parameter (AC-2.6 reading, flagged there). Recorded as amendment A1. |
| R6 | **Strict AC-3.8 reading**: loading shows during each 300 ms debounce, so results flash between keystrokes. | It is the only reading under which "what is shown always corresponds to the text currently in the input" holds. Flagged for the plan gate; the design stage can soften visuals, not behavior. |
| R7 | **`VITE_API_BASE_URL` changes meaning** (absolute URL → `/`); a deployment that serves the bundle without routing `/api` breaks. | No deployment exists in this repo. ADR candidate 2 records the requirement. `vite preview` has the proxy too, so a production-build smoke test works locally. |
| R8 | **Changelog counter collision**: a parallel feature also creates `002-*`. | Tasks list `touch: backend/src/main/resources/db/changelog/changes/*` (spec-driven skill), so the dispatcher serializes them. Changeset ids differ by slug, so both still run. |
| R9 | **Existing frontend tests break** once `HomePage` needs a `QueryClient`. | Planned edits (FC2, FC3) plus the shared `renderWithProviders`. |
| R10 | **Count and page come from different snapshots.** Harmless now (no writes, D1); with a future import, `totalElements` could be briefly off by the rows inserted between the two statements. | Revisit in the import feature: single-statement `LATERAL` variant (Architecture, rejected b). |
| R11 | **The coverage gate stays red** after the generated-code exclude if a class is reachable only via ITs. | Measure with the gate's own command before QE (Coverage approach). Every hand-written class has a unit test by design. |
| R12 | **`AbstractIntegrationTest` → `RANDOM_PORT`** changes the base for all ITs. | Only `DatabaseIsolationIT` exists; it uses the `DataSource` and does not care. |

## Security

**Security-sensitive: YES** (standard-tier `owasp-reviewer` pass in parallel with QE; no
escalation to frontier, because no regulated or personal data is involved).

None of the listed hard triggers apply: no auth, no PII (product names), no upload, no outbound
calls, no payments. It is flagged anyway, because this feature adds the service's **first
public, unauthenticated endpoint**, and that endpoint feeds free text into a SQL pattern.
Surfaces to review:
1. **Injection (A03).** `ProductSearchQuery.parse` → `escapeLikePattern` → jOOQ bind in
   `ProductRepository`. Confirm that no user value is inlined, that `%`/`_`/`\` cannot act as
   wildcards (AC-1.8), and that NUL is rejected.
2. **Resource exhaustion.** Bounds: prefix 1..100, size 1..100, `page × size` computed as
   `Long` (no `Int` overflow into a negative OFFSET), empty prefix rejected (AC-2.2). Huge
   `page` values only cost an index walk over the matches. No rate limiting (spec non-goal);
   note it as accepted.
3. **Information leakage (A05/A09).** 400 bodies carry only fixed messages and never echo input
   (AC-2.8). 500 is generic (AC-2.9). Check the new `toResponse()` logging: it logs exception
   messages that may include SQL text. Container-level 400s under `/api/**` return the fixed
   `{"message":"Bad request"}` (A1): check that `ApiErrorAttributes` never copies the exception
   message, the request URI or the query string into the body.
4. **Log injection.** `application.yml:31` sets `org.jooq.tools.LoggerListener: DEBUG`, which
   logs SQL with **inlined bind values**, so a prefix containing CR/LF reaches the log verbatim.
   Confirm that production logging does not run that logger at DEBUG, or that the log encoder
   escapes control characters.
5. **Same-origin proxy.** `vite.config.ts` proxy is dev/preview only; `API_PROXY_TARGET` is
   not `VITE_`-prefixed, so it is not inlined into the bundle; no CORS headers are added.
6. **Frontend rendering.** Product names and the echoed prefix (empty state) are rendered as
   React text nodes only, never with `dangerouslySetInnerHTML`.

## ADR candidates

One entry per decision; each names what it rejected. Predicted paths (`docs/adr/` does not
exist yet; `adr-writer` creates it):

1. **`docs/adr/20261203-case-insensitive-prefix-match-icu-upper.md`**: case-insensitive
   matching and ordering in Postgres via `upper(x COLLATE "und-x-icu") COLLATE "C"`, with an
   expression index on the same key. *Rejected:* default-collation `lower()` (cluster-locale
   dependent, ASCII-only under `C`; final-sigma context), `citext`, an app-maintained folded
   column, `pg_trgm`, jOOQ `startsWithIgnoreCase`. Constrains every future name-based lookup
   and the import feature (the 500-char bound).
2. **`docs/adr/20261203-same-origin-api-path.md`**: the browser reaches the API same-origin
   under `/api` (Vite proxy in dev/preview; deployment routing expected); `VITE_API_BASE_URL`
   defaults to `/`. *Rejected:* a backend CORS allow-list.
3. **`docs/adr/20261203-query-parameters-parsed-as-domain-input.md`**: endpoints whose error
   contract fixes the parameter order bind query parameters as raw `String?` and validate in
   one ordered `Result`-returning smart constructor. *Rejected:* typed `@RequestParam` + Bean
   Validation + new MVC exception handlers in `GlobalExceptionHandler`. Their ordering follows
   Spring's argument resolution, and type errors pre-empt validation, which breaks AC-2.6.
4. **`docs/adr/20261203-offset-pagination-envelope.md`**: list endpoints return
   `{items, page, size, totalElements, totalPages}`, zero-based, with page-past-end = 200 and
   empty items. This is the service's first list endpoint, so later ones will copy it.
   *Rejected:* keyset/cursor pagination (the spec needs totals and page numbers), Spring Data
   `Page` JSON (not on the classpath, and its shape is not a stable contract).
5. **`docs/adr/20261203-exclude-generated-jooq-from-coverage.md`**: JaCoCo excludes
   `com.example.catalog.dal.jooq`. *Rejected:* measuring generated code (penalizes every schema
   change, invites tests that cannot fail), and lowering the threshold (not ours to change,
   per quality-gates).

6. **`docs/adr/20261203-jooq-lower-case-name-rendering.md`** (amendment A3): jOOQ renders
   identifiers in lower case (`RenderNameCase.LOWER`, one `DefaultConfigurationCustomizer` in
   `common/config`), because codegen reads the H2 mirror, where unquoted identifiers are upper
   case, while Postgres folds them to lower case. Constrains every module's generated classes.
   *Rejected:* `RenderQuotedNames.NEVER` (it works today, but a reserved-word or mixed-case
   identifier then breaks at runtime only); generating jOOQ from a Testcontainers Postgres (drops
   the H2 mirror that AGENTS.md's dual-DBMS convention prescribes, and codegen would need Docker);
   quoted lower-case identifiers in every H2 changelog (a rule each future changelog must
   remember).

Existing ADRs touched by the 2026-12-03 amendment, not new candidates: ADR 1 needs no edit for
A2, because it already says the key is applied identically to the name and the prefix, and the
corrected spelling conforms to it. ADR 3's Risks entry ("malformed percent-encoding") can be
updated to "realised; mitigated by `ApiErrorAttributes`, plan amendment A1". That is an edit to the
existing record by `adr-writer`, not a new decision.

Not an ADR, a fix: compiling `src/main/java` so `package-info.java` takes effect restores what
AGENTS.md already says. Report it upstream to the `spring-kotlin-react` template; every project
generated from it has the same latent `ModularityTest` failure.

## Amendments

### 2026-12-03 (approved_by: maintainer; source: backend-dev drift on T8)

Agent detail is in `decisions.md` (Backend track). Each item names the sections it changed.

- **A1. Container-level 400s under `/api/**` return only `{message}` (AC-2.8; R5 realised).**
  The T8 probe `prefix=%zz` received Tomcat's 400, rendered by Spring Boot's `/error` as
  `{timestamp,status,error,path}`. New `K/common/web/ApiErrorAttributes.kt` returns
  `{"message":"Bad request"}` for status 400 under `/api/**` and delegates everything else. Tests:
  BU8 (unit) and the BI1 `%zz` probe (exact body). It is consistent with ADR
  20261203-query-parameters-parsed-as-domain-input: a container rejection before binding, which
  the ADR's Risks entry anticipates. New task T21; T8 now depends on it. Changed: Architecture
  (components, flow, "Container-level 400s under `/api`"), API contracts (400, defaults line),
  Test strategy (BU8, BI1, AC-2.8 row, coverage), Risks R5, Security 3, ADR candidates.
- **A2. Search predicate spelling.** The plan's spelling, with no `COLLATE "C"` on the pattern,
  fails on Postgres: `collation mismatch between explicit collations "C" and "und-x-icu"`.
  Implemented and verified:
  `upper(name collate "und-x-icu") collate "C" like (upper(cast(? as text) collate "und-x-icu") collate "C") || '%' escape '\'`.
  The key is the same on both sides, so ADR 20261203-case-insensitive-prefix-match-icu-upper holds
  as written, and the index expression is unchanged. Changed: Architecture (shape paragraph,
  predicate block, `COLLATE "C"` bullet), Test strategy (BU3). Already implemented in T5; no new task.
- **A3. jOOQ renders names in lower case.** `Settings.withRenderNameCase(RenderNameCase.LOWER)`
  is applied by a `DefaultConfigurationCustomizer` in `K/common/config/CommonConfiguration.kt`,
  because the H2-generated classes address `"PRODUCTS"`. Changed: Architecture (components,
  predicate note), ADR candidate 6. Already implemented in T5; no new task.
- **A4. MockK artifact `mockk` → `mockk-jvm`** (same version, 1.13.14). On Maven, the `mockk`
  jar is an empty multiplatform stub, so `import io.mockk.*` does not resolve. Changed:
  Architecture (`backend/pom.xml` row). Already implemented in T6; no new task.
