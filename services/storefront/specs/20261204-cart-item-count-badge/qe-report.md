---
feature: 20261204-cart-item-count-badge
rigor: mvp
mode: QE-light (advisory)
date: 2026-12-04
verdict: BLOCKED
performed_by: orchestrator main loop (maintainer instruction: "Run QE checks in the MAIN LOOP (foreground), not background agents")
---

# QE-light report — Cart item count badge

**Verdict: BLOCKED.** Every check that could be executed locally passes, including all
23 ACs (one code defect was found and fixed in round 1 of 2). Two **blocking** rows of the
security floor / SAST could not be executed here: no `betterleaks`/`gitleaks` or `semgrep`
binary is installed on this machine. Per the maintainer's instruction they are recorded as
**pending CI**, not PASS. They run in `.github/workflows/quality.yml` once the maintainer
pushes the branch; the verdict becomes PASS only when those CI rows are green.

Base: `e7a33d7` (approved spec + tasks). Head at verification: `7f22b13`.

## Gate rows

| Row | Blocks at mvp | Result | Evidence |
|---|---|---|---|
| Lint — backend | yes | ✓ PASS | `pnpm exec biome check .` → "Checked 29 files … No fixes applied" (after fix round) |
| Lint — frontend | yes | ✓ PASS | `pnpm lint` (`eslint . --max-warnings 0`) exit 0; `prettier --check src vite.config.ts` clean |
| Typecheck — backend | yes | ✓ PASS | `tsc --noEmit` exit 0 (after fix round); `pnpm build` (`tsc && tsc-alias`) green |
| Typecheck — frontend | yes | ✓ PASS | `tsc -b --noEmit` exit 0; `mise run frontend:build` green (agent) |
| Unit tests — backend | yes (smoke) | ✓ PASS | `vitest run` → 5 files, 38 tests passed |
| Integration tests — backend | yes (smoke) | ✓ PASS | `mise run test:integration` (Testcontainers Postgres 16) → 2 files, 11 tests passed |
| Unit tests — frontend | yes (smoke) | ✓ PASS | `vitest run --coverage` → 6 files, 20 tests passed |
| Coverage | **advisory** | 98.9% / 100% lines | backend unit 98.85% lines (86/87), frontend 100% lines (61/61); gap-to-80%: none. Note: the cart repository is exercised by the integration lane, not the unit coverage run. |
| Secret scan (security floor) | **yes, every tier** | ⏳ **pending CI** | `betterleaks`/`gitleaks` not installed locally — cannot execute here. Runs in `security-floor.yml` via `quality.yml` on push. |
| SAST-high | yes | ⏳ **pending CI** | `semgrep` not installed locally — cannot execute here. Runs in CI on push. |
| Dependency CVE audit | yes (quality-node) | ✓ PASS locally; CI to confirm | `pnpm audit --prod --audit-level high`: frontend "No known vulnerabilities"; backend "1 moderate" (pre-existing — this feature changes no `package.json`/lockfile; below the `high` threshold) |
| Commit lint / linear history | yes, every tier | ⏳ pending CI | CI-only gates; local history is linear, all commits Conventional |
| OWASP review | on trigger match | ✓ PASS | `**/routes/**`, `**/migrations/**` matched; 0 critical / 0 high / 0 medium, 4 low, 3 info (see run trace) |

## Live verification (real app: worktree Postgres + backend :3000 + Vite :5199 `/api` proxy, Playwright)

| AC | Result | Evidence |
|---|---|---|
| AC-1.1 | ✓ | first load → `GET /cart` 200 `{"itemCount":0,"lines":[]}`; `document.cookie` = `""` (cookie is HttpOnly); cookie attributes asserted in `cart.test.ts` |
| AC-1.2 | ✓ | successive requests keep the same cart (counts accumulate across 12 requests) |
| AC-1.3 | ✓ (unit) | malformed/unknown cookie → new cart + replaced cookie in `cart.test.ts`; not probeable live (HttpOnly cookie cannot be forged from page JS) |
| AC-1.4 | ✓ | reload → header button "Cart, 3 items", badge `3` |
| AC-2.1 / 2.3 | ✓ | add sku-a×2 → 2; sku-b×3 → 5; sku-a×1 merges → sku-a quantity 3, total 6 |
| AC-2.2 | ✓ | empty cart → `itemCount: 0` |
| AC-2.4 | ✓ | DELETE sku-b → 3; DELETE missing → 404 `{"error":"Line not found"}` |
| AC-2.5 | ✓ after fix | quantity 0 → 400 `Validation failed`; `{}` → 400 `Validation failed`; **round 1 defect fixed** (below) |
| AC-2.6 | ✓ | `/openapi.json` paths: `/health`, `/cart`, `/cart/lines`, `/cart/lines/{productRef}`; `requestBody.required: true` |
| AC-2.7 | ✓ | quantity 100 → 400; total > 9999 → 400 `Cart item limit exceeded`, cart unchanged (integration test, incl. 5 concurrent adds) |
| AC-3.1 | ✓ | banner = app name "Storefront" + cart button, no navigation |
| AC-3.2 | ✓ | empty cart → button "Cart, empty", no number |
| AC-3.3 | ✓ | badge `3` |
| AC-3.4 / 3.7 | ✓ | 150 items → badge `99+`, accessible name "Cart, 150 items" |
| AC-3.5, 3.6, 3.8 | ✓ (unit) | `CartBadge.test.tsx` / `CartProvider.test.tsx`: `aria-busy` while loading, error name "Cart, count unavailable" with page still rendered, polite live region announces changes |
| AC-4.1 – 4.4 | ✓ (unit) | `CartProvider.test.tsx`: add/remove update from server response, failed mutation keeps last count and rejects, out-of-order responses end at last-issued. No UI calls the hook yet (decision 5) so not exercisable live. |

## Defects

### D1 — POST /cart/lines returned 500 for unusable bodies (code, backend) — FIXED, round 1/2
Observed live: no body, malformed JSON and `text/plain` → `500 {"error":"Internal server error"}`
(also OWASP L3). In-process the no-content-type case even returned 200 with an unvalidated body.
Root cause (backend-dev): request body not `required: true`, so @hono/zod-openapi skipped the
validator; Hono's malformed-JSON `HTTPException` was mapped to 500 by `errorHandler`.
Fix `7f22b13`: `required: true` + 4xx `HTTPException` pass-through (415 → 400). Re-verified live:
no body → 400 `Validation failed`; malformed / empty JSON body → 400 "Malformed JSON in request
body"; `text/plain` → 400 "Unsupported Media Type"; cart unchanged by all of them; regression
gates green.

## Observations (non-blocking, not defects against an AC)
- Dev `StrictMode` double-mount issues two concurrent `GET /cart` on first visit without a
  cookie, creating two carts (the second cookie wins). Dev-only; part of deferred cart-creation
  abuse/cleanup (OWASP L1).
- The 400 for an unparseable body is `{ error: string }` without `issues`, and is not declared in
  the OpenAPI 400 response schema (recorded in decisions.md).
- `mise run lint` / `mise run frontend:lint` skip the lint step as "sources up-to-date" (mise task
  caching), so a cached run can report green without linting — QE ran the linters directly.
  Pre-existing tooling issue, not this feature's.
- Environment fault (not a defect): a bare `docker compose up` outside mise starts the
  primary-tree identity (`storefront` db on :5432) while `DATABASE_URL` targets this worktree's
  db (:5860), so `pnpm db:migrate` fails. Through `mise exec` the migration applies cleanly.
