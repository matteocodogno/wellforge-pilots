---
spec: 20261204
generated: 2026-12-04
synced: 2026-12-04
rigor: mvp
---

# Tasks: Cart item count badge

## Architecture notes

<!-- mvp ONLY: no plan.md exists. These contracts bind the dev agents like a plan would;
     drift against them is drift, routed to the PO. -->

- **Components.**
  - Backend: new Drizzle tables `carts` + `cart_lines`; a cart repository factory returning
    `Effect` values (`backend/src/db/repositories/cart-repository.ts`); a cart router
    `backend/src/routes/cart.ts` built by `createCartRouter(repo)` (repository injected, so
    route unit tests run against an in-memory fake and need no database); mounted at
    `/cart` in `backend/src/routes/index.ts`.
  - Frontend: feature slice `frontend/src/features/cart/` — API client, a `CartProvider`
    context + `useCart()` hook (count state + `addLine` / `removeLine` mutations), the
    `CartBadge` control. App-shell `Header` in `frontend/src/components/Header.tsx` (it is
    the shell, not a feature; it renders the app name and `CartBadge`). `App.tsx` wraps
    the page in `CartProvider` and renders `Header` above `HomePage`.
  - **Origin (decision 8).** `frontend/vite.config.ts` gets `server.proxy['/api']` →
    target = `VITE_API_BASE_URL` (read in vite.config via `loadEnv`, value already in the
    root `mise.toml` `[env]`), `rewrite` strips the `/api` prefix. The browser only ever
    calls the relative path `/api/cart…` with `credentials: 'same-origin'`. No CORS
    middleware is added to the backend. Production reverse-proxying of `/api` is deferred.
  - No new runtime dependencies (no TanStack Query): state is a small React context.

- **Cookie contract.** Name `cart_id`; value = `crypto.randomUUID()` (v4, unguessable);
  attributes `HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000` (30 days), plus `Secure`
  when `NODE_ENV=production`. Resolution on every cart request: cookie absent, not a UUID,
  or UUID with no `carts` row → create a new empty cart and `Set-Cookie` the new id
  (AC-1.1, AC-1.3). A valid known id → that cart, no `Set-Cookie` (AC-1.2). The id is
  never accepted from anywhere but the cookie, and never echoed in a response body.

- **Contracts.** All responses JSON. `Cart` schema (zod, registered in OpenAPI):
  `{ itemCount: number /* int ≥ 0, sum of quantities */, lines: { productRef: string, quantity: number }[] }`.
  `productRef`: string, 1–64 chars, `^[A-Za-z0-9_-]+$` (opaque, no product table).
  - `GET /cart` → `200 Cart`. Creates the cart per the cookie contract when needed.
  - `POST /cart/lines` body `{ productRef, quantity }`, `quantity` int 1–99 →
    `200 Cart` (the updated cart). Existing `productRef` → that line's quantity increases
    (AC-2.3). No cookie / unknown cookie → new cart created, then the line added.
    - invalid body (quantity missing / 0 / negative / non-integer / > 99, bad productRef) →
      `400 { error: "Validation failed", issues }` via the global error handler (AC-2.5,
      AC-2.7 first half).
    - resulting `itemCount` > 9999 → `400 { error: "Cart item limit exceeded", limit: 9999 }`,
      cart unchanged (AC-2.7 second half). Check + write in ONE transaction with the cart
      row locked (`SELECT … FOR UPDATE`) so two concurrent adds cannot both pass the check.
  - `DELETE /cart/lines/{productRef}` → `200 Cart` (line removed, AC-2.4); line not in the
    cart → `404 { error: "Line not found" }`; bad productRef → 400 Validation failed.
  - All three routes defined with `createRoute` so they appear in `/openapi.json` (AC-2.6).

- **Data model.** `carts(id uuid pk, created_at timestamptz not null default now())`;
  `cart_lines(cart_id uuid not null references carts(id) on delete cascade,
  product_ref varchar(64) not null, quantity integer not null check (quantity between 1 and 9999),
  primary key (cart_id, product_ref))`. One migration, generated with `pnpm db:generate`
  into `backend/src/db/migrations/`. The integration lane
  (`backend/src/test/integration-setup.ts`) must apply migrations to its throwaway DB.

- **Frontend behaviour.** `CartProvider` fetches `GET /api/cart` on mount; state is
  `{ status: 'loading' } | { status: 'error' } | { status: 'ready', count }`. Mutations
  set the count **from the server response only** (no optimistic update, AC-4.3); on
  failure they keep the last confirmed count and reject the promise to the caller. Rapid
  mutations (AC-4.4): every request gets a sequence number and only the response of the
  most recently *issued* successful request may set the count. Badge text: hidden for 0,
  loading and error; `1`–`99`; `99+` for ≥ 100. Accessible name: "Cart, empty" /
  "Cart, 1 item" / "Cart, N items" (real N even when ≥ 100); `aria-busy="true"` while
  loading; on error the name is "Cart, count unavailable". Count changes announced in a
  visually-hidden `aria-live="polite"` region (AC-3.8).

- **Deferred (knowingly).** Rate limiting of cart creation (an invalid cookie creates a
  cart per request); cart expiry / cleanup; production `/api` reverse proxy; cross-tab
  sync; a line-count cap; localisation.

## Tasks

- [ ] T1: Cart schema, migration and Effect repository — refs: US-1, US-2, AC-1.1, AC-1.2, AC-1.3, AC-2.1, AC-2.3, AC-2.4, AC-2.7 — deps: none — domain: backend
  - touch: `backend/src/db/schema/**`, `backend/src/db/migrations/*`, `backend/src/db/repositories/**`, `backend/src/test/integration-setup.ts`, `backend/src/lib/errors.ts`
  - repository API (all `Effect`): `create()`, `findById(id)`, `addLine(cartId, productRef, qty)` (fails `CartLimitError` when total would exceed 9999, transactional with row lock), `removeLine(cartId, productRef)` (fails `NotFoundError`), `getCart(cartId)` returning `{ itemCount, lines }`. Add `CartLimitError` to `backend/src/lib/errors.ts`.
  - done when: migration generated and committed; `mise run backend:test:integration` passes a repository integration test covering create, sum-of-quantities, add-merges-line, remove, remove-missing → NotFoundError, and the 9999 limit leaving the cart unchanged; `mise run backend:lint` and `backend:build` green.

- [ ] T2: Cart routes with cookie identity, mounted and in OpenAPI — refs: US-1, US-2, AC-1.1, AC-1.2, AC-1.3, AC-2.1, AC-2.2, AC-2.3, AC-2.4, AC-2.5, AC-2.6, AC-2.7 — deps: T1 — domain: backend
  - touch: `backend/src/routes/cart.ts`, `backend/src/routes/cart.test.ts`, `backend/src/routes/index.ts`, `backend/src/middleware/error-handler.ts`
  - done when: `backend/src/routes/cart.test.ts` (in-memory repository, `mise run backend:test`) proves every contract row above — new cookie with `HttpOnly`/`SameSite=Lax` on first GET, same cart on valid cookie with no new `Set-Cookie`, malformed and unknown cookie → new cart + replaced cookie, itemCount = sum, add merge, remove, remove-missing 404, each invalid quantity → 400 `Validation failed`, >99 → 400, total >9999 → 400 `Cart item limit exceeded` and cart unchanged, and the three paths present in `/openapi.json`; lint + build green.

- [ ] T3: Vite `/api` proxy, cart API client and `CartProvider` / `useCart` hook — refs: US-1, US-4, AC-1.4, AC-4.1, AC-4.2, AC-4.3, AC-4.4 — deps: none — domain: frontend
  - touch: `frontend/vite.config.ts`, `frontend/src/features/cart/api.ts`, `frontend/src/features/cart/CartProvider.tsx`, `frontend/src/features/cart/useCart.ts`, `frontend/src/features/cart/*.test.ts*`
  - done when: tests with a mocked `fetch` (`mise run frontend:test`) prove: initial load sets count from `GET /api/cart` with `credentials: 'same-origin'`; successful add/remove set the count from the response; a failed mutation keeps the last confirmed count and rejects; two overlapping mutations end at the last-issued response's count even if responses arrive out of order; `vite.config.ts` proxies `/api` with the prefix stripped; `mise run frontend:lint` and `frontend:build` green.

- [ ] T4: Header and `CartBadge` with states and a11y, wired into `App` — refs: US-1, US-3, AC-1.4, AC-3.1, AC-3.2, AC-3.3, AC-3.4, AC-3.5, AC-3.6, AC-3.7, AC-3.8 — deps: T3 — domain: frontend
  - touch: `frontend/src/components/Header.tsx`, `frontend/src/components/Header.test.tsx`, `frontend/src/features/cart/CartBadge.tsx`, `frontend/src/features/cart/CartBadge.test.tsx`, `frontend/src/App.tsx`, `frontend/src/App.test.tsx`
  - done when: component tests prove header shows app name (`config.appName`) + cart control and no nav; badge hidden at 0, exact 1–99, `99+` at ≥100; no number and `aria-busy` while loading; error shows no number, name "Cart, count unavailable", page still renders; accessible names "Cart, empty" / "Cart, 1 item" / "Cart, 150 items"; polite live region announces a count change; `App` renders header above home page inside `CartProvider`; frontend lint + build green.

- [ ] T5: All gates green, QE-light verdict, spec status → done — refs: all ACs — deps: T1, T2, T3, T4 — domain: qe
  - touch: `specs/20261204-cart-item-count-badge/qe-report.md`, `specs/20261204-cart-item-count-badge/spec.md`
  - done when: QE-light PASS recorded in `qe-report.md`, run trace written, `/wellforge:done` gate passes.

## Coverage

| AC | Tasks |
|---|---|
| AC-1.1, AC-1.2, AC-1.3 | T1, T2 |
| AC-1.4 | T3, T4 (cookie persists across reload; provider refetches on mount) |
| AC-2.1, AC-2.3, AC-2.4, AC-2.7 | T1, T2 |
| AC-2.2, AC-2.5, AC-2.6 | T2 |
| AC-3.1 – AC-3.8 | T4 |
| AC-4.1 – AC-4.4 | T3 |

## Overlap check (effective graph)

- T1 ↔ T2: no `touch:` overlap beyond the declared dep (T2 deps T1). T1 also edits
  `backend/src/lib/errors.ts`; T2 does not.
- T3 ↔ T4: overlap on `frontend/src/features/cart/*.test.ts*` glob vs `CartBadge.test.tsx`
  → already ordered by the declared dep T4 → T3.
- Backend track (T1→T2) and frontend track (T3→T4) share no paths and could run in
  parallel; **scheduled sequentially in the main tree** because `worktree.baseRef: head`
  could not be verified in the effective settings (worktree-isolation preflight row not
  green → sequential fallback).
