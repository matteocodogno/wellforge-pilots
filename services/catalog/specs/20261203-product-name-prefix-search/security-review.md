---
feature: 20261203-product-name-prefix-search
reviewer: wellforge:owasp-reviewer
date: 2026-12-03
reviewed_at: 913955f
verdict: FAIL
---

# Security review (OWASP Top 10) — product name prefix search

> Saved by the orchestrator from the reviewer's returned report (the reviewer could not write files in this session). Content is the reviewer's; static read only, no tests or dependency audit run by the reviewer.

**Verdict: FAIL (review required)** — 0 critical · 0 high · 1 medium · 3 low · 4 info.

## Findings

### F1 — [A09 / CWE-117] MEDIUM — Log injection via jOOQ DEBUG logging of inlined bind values
- `backend/src/main/resources/application.yml:30-31` sets `org.jooq.tools.LoggerListener: DEBUG` and `com.example.catalog: DEBUG` in the only config file (no profile, no logback config), so they apply in production.
- At DEBUG jOOQ logs the executed SQL with bind values inlined, so the user's `prefix` reaches the log. `parsePrefix` (`products/api/dto/ProductSearchQuery.kt:53-64`) rejects only NUL; interior CR/LF is accepted (`prefix=a%0A2026-12-03 ... ERROR ...`). Unauthenticated endpoint; the default console pattern does not escape CR/LF → forged log lines.
- The setting dates from the scaffold; this feature makes it user-reachable.
- **Fix (primary):** move both DEBUG lines to a local-only profile (`application-local.yml`); base config `com.example.catalog: INFO`.
- **Fix (defence in depth):** reject control characters in `parsePrefix` (`trimmed.any { it.isISOControl() }` → 400 with fixed message), tests for `%0A`, `%0D`, `%09`, `%7F`; or strip `[\r\n]` in the logback encoder with `%replace`.

### F2 — [A04] LOW — No rate limiting on an unauthenticated, O(matches) query (accepted non-goal)
- `ProductSearchController.kt:23-32`, `ProductRepository.kt:41-70`: `count(*)` over matches + LIMIT/OFFSET walk.
- Offset arithmetic is safe (`page.toLong() * size` ≤ ~2.1e11, no overflow, no negative offset; size ≤ 100, prefix ≤ 100).
- Mitigate at the gateway (per-IP limit, timeout); optionally cap the offset and set `statement_timeout`.

### F3 — [A05] LOW — Error-path logging may carry user-derived text
- `GlobalExceptionHandler.kt:33-36`: `logger.error(cause) { "$label: $message" }` may include SQL / Postgres DETAIL with the value. Log only; 500 body is constant `{"message":"Internal error"}`. Rejecting control characters removes the user-controlled part.

### F4 — [A05] LOW — Default error attributes for non-400 statuses under `/api`
- `ApiErrorAttributes.kt:25-29`: only 400 under `/api` is flattened; other statuses use Spring defaults (echo `path`, no message/stacktrace since `server.error.include-*` defaults to `never`). No leak today.
- Pin `server.error.include-message`, `include-stacktrace`, `include-binding-errors` to `never` in `application.yml`.

## Checked and sound (info)
- **SQL injection / LIKE escaping:** prefix bound via `DSL.val(escapeLikePattern(prefix))` (`ProductRepository.kt:30-35`); `escapeLikePattern` (`LikePattern.kt:10-16`) escapes `\`, `%`, `_` in one pass with `ESCAPE '\'`; NUL rejected; limit/offset bound; no string interpolation of user input into SQL. Planner note: after pgjdbc's generic plan (5 executions) a parameterised LIKE may stop using the btree range scan — check with `EXPLAIN` under `plan_cache_mode=force_custom_plan`.
- **400 bodies:** fixed strings, never echo input (AC-2.8); `ApiErrorAttributes` uses the literal `"Bad request"` and reads the URI only for the path check.
- **XSS:** names and prefix render as React text children (`SearchResults.tsx`, `SearchAnnouncer.tsx`); no `dangerouslySetInnerHTML`/`innerHTML` in `frontend/src`; `SearchError` fixed text; `http.ts` drops non-2xx bodies; URL via `URLSearchParams`; responses decoded with Effect Schema.
- **Dev proxy / config:** proxy dev+preview only; target from non-`VITE_` `API_PROXY_TARGET` (not bundled), default `http://localhost:8080`; `VITE_API_BASE_URL="/"` same-origin, no CORS; no hardcoded secrets in `mise.toml`, changelogs or frontend.
- **Dependencies:** no new runtime deps (`@testing-library/user-event` dev, `mockk-jvm` test, `build-helper-maven-plugin` 3.6.0 build); lockfile committed; `pnpm audit`/osv-scanner remains the enforcement point (not run by the reviewer).
- **Schema:** `products` has a CHECK on name length; no PII; index expression matches the query expression.

## Required before PASS
1. F1 (medium): stop logging inlined bind values at DEBUG outside local dev (and, optionally, reject control characters in `prefix` with tests).

## Re-verification — fix round 1 (bf82777), 2026-12-03

Fresh `wellforge:owasp-reviewer` dispatch, static read. **Verdict: PASS** — 0 critical · 0 high · 0 medium · 4 low.

| Finding | Status |
|---|---|
| F1 (medium) | **Resolved**: DEBUG levels moved to `application-local.yml`, activated only by `backend:run`/`backend:dev`; base `com.example.catalog: INFO`; pinned by `LoggingConfigTest`. |
| F2 (low) | Open, low: no rate limiting (accepted non-goal; gateway). |
| F3 (low) | Open, low: `GlobalExceptionHandler.kt:34` logs the jOOQ `DataAccessException` message (SQL with `?` placeholders + Postgres text, possibly DETAIL); no known input puts a raw prefix there. |
| F4 (low) | **Resolved**: `server.error.include-*` pinned to `never` (`application.yml:36-41`), tested. |
| Residual (low) | `parsePrefix` still accepts CR/LF/control chars: defence in depth, deferred to the maintainer as a scope decision. |

Process note: "never enable `local` in a deployed environment" is enforced only by a comment and a file-content test; whoever adds deployment config must carry it over.
