# QE report: 20261203 product name prefix search

## QE verdict: PASS (blocked-row re-run, 2026-12-03, at 8757558, rigor production)

All five rows that were BLOCKED in the first pass below were run again. Every one is now green. Per the maintainer's instruction, the orchestrator ran them in the main loop, because tools are denied to background agents. The first pass's 37/37 executed-AC result and its gate table (at 913955f) still stand. Since then the code has changed only by `bf82777` (the security fix: logging config, `server.error.*`, `LoggingConfigTest`), and the CI run below re-ran every gate on the feature tip.

| Row (previously BLOCKED) | Evidence | Result |
|---|---|---|
| Secret scan | CI run 47218318348 on 8757558 (branch `wf003-catalog`, draft PR #1). `security floor (secrets) · catalog / secret scan (betterleaks)` passed | PASS |
| SAST | Same run. `Semgrep SAST` passed in both `backend (JVM) · catalog / quality` and `frontend (Node) · catalog / quality` | PASS |
| Dependency audit (backend critical-CVE + frontend) | Same run. Backend `Dependency audit (osv-scanner)` passed, and frontend `Dependency audit (fail on high+)` passed. The local `pnpm audit` from the first pass was also clean | PASS |
| Mutation, changed lines (production threshold 60%) | Same run, measured in CI, so no local run was needed. **Backend (PIT): 92.4%** on changed lines (73 detected, 2 survived, 4 without coverage, of 86). **Frontend (Stryker): 88.0%** on changed lines (212 detected, 28 survived, 1 without coverage, of 241). Both are above 60%. CI marks the job advisory, but both scores clear the production threshold | PASS |
| Cross-stack smoke through the Vite proxy | Local run: `mise run backend:run` (compose DB `catalog_wtdf9db349`, port 5649) plus `mise run frontend:dev` (5173). 32 `smoke-`-prefixed products seeded, then deleted afterwards (`DELETE 32`). Requests were sent with a same-origin `fetch` from a Playwright page on `http://localhost:5173`, because `curl` still needed approval despite the stated permission (see the note below). Results:<br>• `prefix=SMOKE-%C3%89C` gives 200 with `smoke-Éclair`, `smoke-éclair au chocolat` (Unicode case-folding).<br>• `smoke-ecl` gives `smoke-ECLAIR`, `smoke-Eclipse`, and does not match `Éclair` (no accent folding).<br>• `smoke-100%25` gives only `smoke-100%_cotton`, and `smoke-a_` gives only `smoke-a_b` (literal `%` and `_`).<br>• `%20smoke-zeb%20` gives `smoke-Zebra` (trimmed).<br>• `smoke-widget&size=10&page=2` gives Widget 21–25 with `page 2, size 10, totalElements 25, totalPages 3`.<br>• `page=99` gives 200 with empty items.<br>• `nomatch-xyz` gives 200 with empty items and `totalPages 0`.<br>• 400 `{message}` for: `prefix=` ("prefix must not be blank"), `size=0`, `page=-1`, missing prefix ("prefix is required"), `prefix=&size=abc` (prefix named first, AC-2.6), `%zz` gives `{"message":"Bad request"}` (A1), and NUL gives "prefix contains an unsupported character" | PASS |
| Exploratory browser pass (design.md states, a11y, keyboard) | Playwright on `/`:<br>• **Idle:** labelled `searchbox` "Search products by name", hint text present, `maxLength=100`.<br>• **Debounce:** typing `smoke-wid` one character at a time sent **1** request (`prefix=smoke-wid&page=0&size=20`).<br>• **Results:** "25 products", 20 names, "Page 1 of 2", Previous disabled, polite live region "25 products. Page 1 of 2."<br>• **Keyboard paging:** Tab moves to Next, Enter loads page 2 (Widget 21–25, "Page 2 of 2", Next disabled), **focus moves to the `Search results` section**, and the live region updates.<br>• **Empty:** "No products start with "nomatch-xyz"", also announced.<br>• **Whitespace-only input:** returns to idle with no results.<br>• **Error:** an injected 500 shows `role=alert` "Something went wrong while searching." with a Retry button, and Retry gives "1 product | smoke-Zebra" with focus on the results.<br>• **Console:** only `favicon.ico` 404 (scaffold, not this feature) plus the browser's own "Failed to load resource" lines for the deliberate 400 smoke requests | PASS |

`vite preview` also proxies `/api` (T20 done-when). The production bundle was served on 4173 with the backend on 8080, and three `smoke-` products were seeded and then deleted. `fetch('/api/products/search?prefix=SMOKE-APP')` returns 200 with `smoke-apple pie`, `smoke-Apple Watch` (upper-cased code-point order, as confirmed for AC-1.5). The search box on `/` with `smoke-app` shows "2 products" with both names. **PASS.**

Not observed in the browser: the transient loading state between keystrokes (AC-3.8). It is too brief to capture reliably with this tooling. It remains covered by the jsdom tests from the first pass.

Note on permissions: `curl http://localhost:*` was still refused as "requires approval" in this session. The smoke row therefore used the browser's same-origin `fetch` through the same Vite proxy. That exercises the same path (browser → 5173 → proxy → 8080).

Defects from this re-run: none. The low items from the first pass still stand (eager `HomePage` import and chunk-size warning; `gcTime: 0` not isolated; `searchProductsUrl.ts:12` branch). One more low item: no `favicon.ico`, a scaffold gap.

---

## First pass (913955f): BLOCKED, now superseded by the re-run above

Blocked rows, up front (these did not run; the caller re-runs QE for them only):

1. Cross-stack smoke (backend + Vite proxy + search box in a browser): `curl` and the Playwright `browser_navigate` tool were both denied by the permission system. The servers did start (`mise run backend:run` ran jOOQ codegen and Liquibase and began compiling; `mise run frontend:dev` served on 5173). I did not confirm the backend finished starting, I seeded no products, and I stopped both servers.
2. Mutation pass (Stryker for `frontend`, PIT for `backend`): `run-mutation.sh frontend --diff-base c9847a9~1 --install` was denied. Without `--install` the script exits 2 with "Stryker is not installed in frontend". PIT needs the same install and was not tried.
3. CI-only checks (secret scan, SAST): `gh run list --commit` was denied. The branch is also unpushed, so no run exists for this commit.
4. Backend critical-CVE audit: no local tool is configured for it.

## QE verdict: BLOCKED (measured at 913955f, full mode, rigor production)

No row is red. Rows 1 to 3 above did not execute, so this is not PASS.

| Check | Threshold | Actual | Result |
|---|---|---|---|
| `mise run backend:test` (unit lane) | green | 71 tests, 0 failed. Run fresh with `--force`, because the plain task skipped on the mise cache. | ✓ |
| `mise run backend:test:integration` | green | 25/25 (`ProductSearchIT` 22, `ProductSearchFailureIT` 1, `DatabaseIsolationIT` 2), run fresh against Testcontainers Postgres | ✓ |
| `mise run backend:lint` (ktlint) | 0 findings | clean | ✓ |
| `pnpm exec eslint . --max-warnings 0` (fresh) | 0 | clean | ✓ |
| prettier `--check src` | clean | clean | ✓ |
| `mise run frontend:test` (vitest) | green | 17 files, 120 tests, 0 failed | ✓ |
| `mise run frontend:build` | success | `tsc -b` and `vite build` OK. One chunk is 515.9 kB, which trips Vite's 500 kB size warning (see D1). | ✓ |
| Backend coverage (JaCoCo, unit lane, gate configuration) | ≥80% | 95.8% of lines (159 covered, 7 missed). The misses are `CommonConfiguration`, `Application`, `ModuleMetadata` and one `ProductRepository` line (the DataAccessException path, which `ProductSearchFailureIT` exercises, and the unit lane does not run ITs). | ✓ |
| Frontend coverage (vitest v8) | ≥80% | statements 100%, branches 99.03%, functions 100%, lines 100% | ✓ |
| `pnpm audit --prod --audit-level=critical` | 0 critical | No known vulnerabilities found | ✓ |
| Backend dependency audit | 0 critical | no local tooling | BLOCKED |
| Secret scan and SAST (CI, betterleaks and semgrep) | CI run on this commit | `gh` denied, and the branch is unpushed | BLOCKED |
| Mutation, changed lines (production gate) | ≥ gate threshold | not run, `--install` denied | BLOCKED |
| Exploratory UI pass (design.md states, a11y, keyboard) | every designed flow | not run in a real browser, browser tool denied. Component and ARIA behaviour is covered by jsdom tests (see US-3/US-4). | BLOCKED |
| Cross-stack smoke through the Vite proxy | `/api/products/search` via 5173 | not run | BLOCKED |
| AC coverage | 37/37 | 37/37 have an executed test and pass (table below). 5 of them (AC-3.1, AC-3.2, AC-3.3, AC-3.8, AC-3.9) pass in jsdom only. | ✓ |

Servers stopped, no data seeded, `frontend/coverage/` removed, working tree clean.

## Per-AC summary: 37 PASS (executed), 0 FAIL, 0 BLOCKED

Tests were mapped by test name and tag, not by the implementation's behaviour.

| ACs | Evidence |
|---|---|
| AC-1.1 to 1.10 | `ProductSearchIT` (real HTTP, Postgres), one test per AC. 1.5 has two tests, one for folded order with paging and one for the id tie-break. 1.3 includes éclair, `eclair` not matching, and Greek final sigma. `ProductRepositoryTest`, `LikePatternTest` and `ProductSearchPageTest` add unit coverage. |
| AC-2.1 to 2.7 | `ProductSearchIT` (400 messages naming `prefix`/`page`/`size`, prefix 100/101, size 0/-1/101/abc/2.5, page -1/abc, first-invalid ordering, past-end page and page=2147483647), plus `ProductSearchQueryTest` (17 tests). |
| AC-2.8 | `assertBadRequest` checks every 400 for a body of exactly `{message}` and no stack-frame or SQL text. It also covers the malformed `%zz` container-level 400 (T21). |
| AC-2.9 | `ProductSearchFailureIT` (a real SQL failure gives `{"message":"Internal error"}` with the cause logged), plus `GlobalExceptionHandlerTest`. |
| AC-3.1 to 3.11 | `ProductSearch.test.tsx` (32 tests tagged by AC), `HomePage.test.tsx`, `useDebouncedSearchTerm.test.ts`, `searchProducts.test.ts` and the component tests. AC-3.11 is also covered by the `ProductSearchIT` fixture for the raw URL `100%25+%26+%23%2B%C3%A9`. |
| AC-4.1 to 4.7 | `ProductSearch.test.tsx` pagination block, `SearchPagination.test.tsx`, `deriveSearchView.test.ts`. |

Caveat: the frontend ACs were executed against jsdom with a fetch stub. They were not run against the real API through the proxy (blocked row). The backend half of AC-3.11 does run over real HTTP. AC-3.3 timing uses fake timers with `fireEvent`, and AC-3.8 and AC-3.9 are driven by deferred stubs. This is real behaviour, but not a browser's behaviour.

## Defects

None red. Observations, none of them blocking:

- D1 (code, dev, low): `frontend/src/lib/router.ts` imports `HomePage` eagerly. AGENTS.md says to "lazy-load every page", and the build warns about a 515.9 kB chunk. This is an inherited scaffold choice and no AC covers it.
- D2 (test gap, advisory): `decisions.md` notes that `gcTime: 0` is not isolated by any test. `searchProductsUrl.ts` line 12 has one uncovered branch (96.55% in that folder).
- D3 (process): `mise run <task>` skips on its cache and reports "Finished" without running anything. A cached green is not evidence, so the lanes above were forced fresh (`mise run --force`, run in the service directory).

Environment faults: none. The permission denials listed under "Blocked" are tool-permission issues, not product failures.

## Tests added and commits

No tests were added, because every AC already had a covering test. The only commit is this report.

## Security

The change adds a public endpoint that takes user input, builds a LIKE pattern and renders it into SQL. An `owasp-reviewer` pass is recommended and is running in parallel (`security-review.md`).

## Unblocking

- Smoke and exploratory UI: allow `curl` to localhost, or the Playwright navigate tool, then re-run only those rows. Seed with a few `insert into products(name)` rows and remove them afterwards.
- Mutation: allow `run-mutation.sh <pkg> --install` for `frontend` and `backend`.
- CI rows: push the branch (a user decision) or provide a run id, then read it with `gh run view`.
