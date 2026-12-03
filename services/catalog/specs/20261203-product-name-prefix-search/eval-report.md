---
spec: 20261203
evaluated: 2026-12-03
rubric: default-v4
score: 81.6
verdict: PASS
---
# Eval report: Product search by name prefix

**Rubric.** Resolved at step 3, the tool-bundled copy:
`/Users/hermes/claude-workspace/repos/wellforge-plugin-v2781/wellforge-plugin/config/eval-rubric.yml`, `version: default-v4`.
Steps 1 and 2 were missing: there is no `gates/configs/eval-rubric.yml` and no `.wellforge-gates/`. The spec dir has no `eval.md`, so no overrides apply.
**Scope.** The feature diff is `d00ae5c..117304d`: 91 files and 31 commits. The code tip is `bf82777`. Everything after it is docs and specs only.
**Conditional dimensions.** `design_fidelity` applies because `design.md` exists. `ui_craft` applies because the diff touches `.tsx` files.

**Evidence I gathered myself at HEAD:**
- `vitest run`: 17 files, 120/120 pass.
- `mvn test` (unit lane): 74/74 pass across 12 suites.
- failsafe ITs: `ProductSearchIT` 22/22, `ProductSearchFailureIT` 1/1, `DatabaseIsolationIT` 2/2, all on Testcontainers Postgres.
- `slop-check.py --diff-base d00ae5c`: 9 UI files scanned, 0 findings.
- CI run 47218318348 on `8757558`: all 9 jobs green. I also read the PIT and Stryker job logs and their per-line annotations.

**What I could not check.** Downloading the mutation artifacts needed approval (`gh run download` / `gh api .../artifacts`), so I could not see the individual mutant diffs. The survivor triage below is my inference from CI's per-file and per-line annotations.

| Dimension | Weight | Score (/5) | Floor | Weighted | Evidence |
|---|---|---|---|---|---|
| AC satisfaction | 35 | 4 | 4 | 28.0 | All 37 ACs have a passing test. AC-1.1–1.10 and AC-2.1–2.8 are tested over real HTTP against Postgres (`ProductSearchIT`, one test per AC; I re-ran it, 22/22) and also seen in QE's proxy smoke run (qe-report.md:13). AC-2.9: `ProductSearchFailureIT` (real SQL failure → `{"message":"Internal error"}`, cause logged). AC-3.x/4.x: `ProductSearch.test.tsx` (32 tests tagged with AC ids) plus QE's Playwright pass (qe-report.md:14). Two ACs have only one kind of evidence: AC-3.8 has a test but was not observed in a browser (qe-report.md:18), and the "data store unavailable" half of AC-2.9 is tested only with a mocked `SQLException` (`ProductRepositoryTest.kt:111-118`). |
| Spec fidelity / no drift | 20 | 4 | 3 | 16.0 | The implementation matches plan amendments A1–A4. The maintainer approved them at the drift gate (`.forge/runs/2026-12-03T2202Z…json` gates[0]). Additions beyond the spec are all recorded: `ApiErrorAttributes` (A1, `ApiErrorAttributes.kt:17-39`), the jOOQ `RenderNameCase.LOWER` setting (A3, `CommonConfiguration.kt:17-25`), the `src/main/java` build fix (plan "Prerequisite"), the NUL rejection (plan API contract), `SearchAnnouncer`/`useResultsFocus` (design.md:96-98), and the `local` logging profile plus `server.error.include-*` pinning (security fix `bf82777`). Documentation gaps: plan.md:184 reads AC-2.6 as not applying to an undecodable query string (`prefix=%zz&size=abc` → "Bad request", no parameter named), but spec.md was never updated. The plan's frontend inventory (plan.md:267-288) still omits the two NEW design files. |
| Test quality | 20 | 4 | 3 | 16.0 | Strong tests that would fail if the behaviour broke: exact message strings, the `prefix,page,size` ordering matrix (`ProductSearchIT.kt:253-259`), page walking with an id tie-break (`:133-150`), Greek final sigma (`:123`), an `EXPLAIN` check that the index is used (`:323-350`), Tomcat's real decoding of the `%zz` probe (`:289-298`), deferred-fetch race and abort tests (`ProductSearch.test.tsx:184-247`). Mutation score on changed lines: PIT 92.4% (2 survived, 4 no coverage) and Stryker 88.0% (28 survived, 1 no coverage), both from CI job logs. **There is no `mutation.json`, and QE triaged none of the survivors.** By my reading of the annotated lines most are equivalent or cosmetic. Exceptions: `useProductSearchQuery.ts:18` (`refetchOnReconnect: false`, a plan-required option for AC-3.3; no test kills it), and `useProductSearch.ts:47` (the `previous()` guard is untested at hook level; only `next` is, `useProductSearch.test.tsx:91`). Also, the hook test "returns to "" immediately" (`useDebouncedSearchTerm.test.ts:44-52`) cannot see the render-time reset it is named for, so the `useDebouncedSearchTerm.ts:25` mutants survive. See Findings. |
| Code quality & conventions | 15 | 4 | 3 | 12.0 | Follows the project and skill patterns: an ordered smart-constructor `Result` parser with a private constructor (`ProductSearchQuery.kt:20-90`), `fold` + `toResponse()` in the controller (`ProductSearchController.kt:28-32`), records kept inside `dal/`, the escaped prefix always bound (`ProductRepository.kt:30-35`), a `Long` offset, and the page query skipped when no rows can be returned (`ProductSearchService.kt:26-33`). Frontend: Effect at the boundary, a pure `deriveSearchView`, the page reset derived rather than done in an effect. ktlint, ESLint (`--max-warnings 0`), SAST and audit are green in CI. No hallucinated APIs: the Boot 4 `org.springframework.boot.webmvc.error.DefaultErrorAttributes` compiles and is exercised end to end. Nits are listed under Findings. |
| Design fidelity (UI) | 15 | 4 | 3 | 12.0 | design.md is complete: 4 flows, a 5-state table with must-not-show columns, verbatim copy, an a11y plan (labels, live regions, keyboard, focus after paging/retry, contrast and motion, mobile) and reuse mapped to Mantine. The implementation realises it: copy is verbatim (`ProductSearch.tsx:28-31`, `SearchStatus.tsx:7`, `SearchError.tsx:9`), the results region is always mounted with `tabIndex=-1` (`ProductSearch.tsx:39`), there is a polite announcer and a single `role=status`, and focus moves to the results on Next/Previous/Retry (tested `ProductSearch.test.tsx:377-393`; seen in the browser, qe-report.md:14). Gaps: design.md is still `status: draft` and no design gate is recorded. design.md:151 asked for confirmation of the hint copy and none is on record. The 320 px `break-words` and focus-outline items were never inspected visually. |
| UI craft | 10 | 5 | 2 | 10.0 | `slop-check --diff-base d00ae5c`: 9 files, 0 findings. The CI `ui-slop` job is green. There are no `slop-ok` markers in the diff. Spacing uses the Mantine and Tailwind scales (`gap="md"`, `p-8`, `min-h-16`). Colours come from the Mantine defaults. The copy is specific to this product. |
| Trajectory | 10 | 4 | 2 | 8.0 | Four `wellforge-run/v3` traces show the right order: PO spec → gate 1 → scout → architect → gate 2 → adr-writer → designer → tasks → backend-dev/frontend-dev → drift raised (T8) → human amendment gate → T21/T8/T9 → owasp FAIL → fix round 1 → owasp PASS. QE ran and was BLOCKED first. Gaps: the PASS re-run of QE's blocked rows was done by the orchestrator in the main loop, not by the QE agent (qe-report.md:5), so it is less independent, and no run trace covers it (the last trace still says `"qe": "BLOCKED"`). Tasks were produced by a `general-purpose (sonnet)` agent instead of the tasks procedure (2047Z trace). |
| **Total** | 125 applicable | | | **102.0 → 81.6/100** | normalised: 102 / 125 × 100 |

**Verdict: PASS.** The total is 81.6, against a `pass_score` of 80. Every applicable dimension is at or above its floor. The margin is narrow: dropping any one dimension from 4 to 3 makes the eval FAIL.

## Findings

- **AC satisfaction (4).** To reach 5, every AC needs both a test and observed behaviour.
  - AC-3.8: only the jsdom test covers it (`ProductSearch.test.tsx:184-208`). The stale-response race was never reproduced in a browser.
  - AC-2.9, "data store unavailable": nothing tests a refused connection or a missing pool end to end. Only the renamed-table SQL failure is tested over HTTP. The plan's argument that a non-transactional design makes connection failures surface inside `Result.catching` (plan.md:145-151) is sound but has no test.
  - AC-2.6 holds for every parameter that decodes. For a malformed `%`-sequence the behaviour rests on the plan's reading (plan.md:184-185), which the maintainer approved through amendment A1 but which is not written into spec.md.
  - Owner: **PO** should fold the AC-2.6 reading into spec.md. **QE/dev** can add a browser check for AC-3.8 if they want.

- **Spec fidelity (4).** No behaviour drifts from the amended plan. The gaps are in the documents:
  - spec.md still states AC-2.6 without the undecodable-query exception (owner **PO**).
  - The frontend inventory in plan.md does not list `SearchAnnouncer.tsx` and `useResultsFocus.ts`, although design.md:149-150 asked for it (owner **architect**).
  - `ApiErrorAttributes` now reshapes every 400 under `/api/**`, not just this endpoint's. That is approved and recorded in ADR 3, but it is a cross-cutting behaviour change that this feature introduced.

- **Test quality (4). No mutation.json exists, and I triaged the survivors myself.** Survivors I believe are real gaps (not equivalent):
  - `frontend/src/features/product-search/hooks/useProductSearchQuery.ts:18`, `refetchOnReconnect: false`. A `true` mutant survives. The plan names this option as needed for AC-3.3 ("exactly one request", plan.md:293-299), but only window focus is tested (`useProductSearchQuery.test.tsx:62`). The same applies to `gcTime: 0`, which decisions.md:22 says no test isolates.
  - `frontend/src/features/product-search/hooks/useProductSearch.ts:47`, the `previous()` guard. A mutant survives. At the UI level the disabled button masks it (AC-4.2), but calling the hook on page 0 would request `page=-1`, and nothing tests that.
  - `frontend/src/features/product-search/hooks/useDebouncedSearchTerm.ts:25`. The test named for the synchronous reset (`useDebouncedSearchTerm.test.ts:44-52`) only checks after `rerender`, when the effect has already run, so it asserts less than its name says. AC-3.9 still holds through `useProductSearch.ts:24` and `deriveSearchView` rule 1, which makes the mutant equivalent at the AC level. The test itself is still weak.

  Survivors I judge equivalent or cosmetic:
  - the `http.ts` tagged-error names (5): the UI treats every error alike for AC-3.7;
  - `SearchAnnouncer.tsx:18-20` (4): returning `undefined` renders the same as `''`;
  - `SearchResults.tsx:12`: styling props;
  - backend `GlobalExceptionHandler.kt:34` and `ProductRepository.kt:79`: log or default-message text;
  - NoCoverage on the `ProductSummary`/`ProductSearchPage` data-class lines.

  Owner: **dev (frontend)** for the two tests. **QE** for the missing `mutation.json` and survivor triage, which a production-tier QE pass should have produced. The rubric gives 4–5 only "with every survivor triaged", so this 4 rests on my own triage.

- **Code quality (4).** Nits, none of them blocking:
  - (a) AGENTS.md says "logic lives in hooks, never in component bodies", but `announcementFor` sits in `SearchAnnouncer.tsx:6-24`, and `withFocus` plus the pagination selection sit in the body of `ProductSearch.tsx:18-22`.
  - (b) `DeriveSearchViewInput.page` is declared and passed but never read (`deriveSearchView.ts:8,34-38`).
  - (c) The frontend and backend trim different character sets. JS `String.prototype.trim` keeps U+001C–U+001F, while Kotlin `trim()` strips them; JS strips U+FEFF, Kotlin keeps it. So input made only of U+001C–U+001F sends a request that the API rejects with 400, and the UI shows an error instead of idle.
  - (d) `parsePrefix` still accepts CR/LF and other control characters (security-review.md:57, deferred to the maintainer). F3 is open: `GlobalExceptionHandler.kt:34` logs `DataAccessException` text.
  - (e) `role="alert"` is passed to a Mantine `Alert`, which already renders that role (`SearchError.tsx:7`).
  - (f) The fully qualified `org.jooq.exception.DataAccessException` is used inline (`ProductRepository.kt:78`).
  - Owner: **dev**.

- **Design fidelity (4).**
  - design.md frontmatter is still `status: draft`, and none of the four traces records a design gate. The hint copy (design.md:151, "Confirm at the design gate") went out unconfirmed.
  - Nobody checked the 320 px wrap or overflow of a 100-character unbroken prefix, or the visible focus outline on the results region.
  - Owner: **designer** (mark approved, or record the confirmation) and **QE** (a narrow-viewport check).

- **Trajectory (4).**
  - The QE PASS rows were executed by the orchestrator, not by `wellforge:quality-engineer`, and no run trace records that session. `2026-12-03T2202Z` still shows `"qe": "BLOCKED"` and `"eval": null`.
  - The tasks stage went to a general-purpose agent.
  - Owner: **orchestrator/process**, to write a trace for the QE re-run and this eval.

## Recommended next step
- PASS. The spec may move to `done` through `/wellforge:done 20261203` once T20's other done-when items are confirmed.
- Before or soon after closing, cheaply raise the thin margin:
  - add the two frontend tests (`refetchOnReconnect`, `previous()` on page 0) and tighten the synchronous-reset assertion (dev);
  - have QE commit a triaged `mutation.json` (QE);
  - fold the AC-2.6 reading into spec.md (PO);
  - flip design.md out of `draft` with the hint copy confirmed (designer).
