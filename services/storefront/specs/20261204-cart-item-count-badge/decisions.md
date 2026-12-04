# Decisions — Cart item count badge

Choices the agents made that the spec, plan and tasks did not dictate. Disagree with one?
It is drift: amend the spec/plan and re-sync tasks — do not quietly edit the code.

## T1, T2 · backend-dev · 2026-12-04
- interpretation: `addLine` and `removeLine` return the updated cart view, not void. This is a superset of the task's stated API (`getCart` still exists). — why: it saves a second query and gives the route an atomic result — where: `backend/src/db/repositories/cart-repository.ts`
- interpretation: `findById` returns a boolean, and `create()` returns the new id string (the repository generates the UUID itself). — why: the cookie contract only needs existence and the id — where: `cart-repository.ts`
- default: `CartLimitError` carries `{ limit }`, and the exported constant `CART_ITEM_LIMIT = 9999` lives in the repository module, where the route imports it. — why: one source for the limit — where: `cart-repository.ts` and `lib/errors.ts`
- assumption: the router passes a `defaultHook` that throws the `ZodError`, so the existing global handler produces `400 { error: "Validation failed", issues }`. — why: it reuses the handler without editing `error-handler.ts`, so that file is untouched — where: `backend/src/routes/cart.ts`
- assumption: `NotFoundError` with resource `Line` maps to 404 `{ error: "Line not found" }`; `removeLine` maps its `CartLimitError` branch to `Effect.die` because it cannot occur. — why: this keeps the error types honest — where: `cart.ts` and `cart-repository.ts`
- scope: no `/cart` addition to `app.test.ts`; `routes/index.ts` builds the real repository from `db` at router creation (construction runs no query, so the existing mocked-db `app.test.ts` still passes). — why: `app.test.ts` is outside the `touch:` list — where: `backend/src/routes/index.ts`
- scope: ran `biome check --write` through `pnpm lint:fix` on the backend only (mise has no `backend:lint:fix` task). It reformatted just my new files.

## T3, T4 · frontend-dev · 2026-12-04
- default: `vite.config.ts` became a `defineConfig(({ mode }) => …)` function that reads `VITE_API_BASE_URL` via `loadEnv`, falling back to `http://localhost:3000` — why: the contract requires `loadEnv`; the fallback only affects the dev proxy target (`mise.toml` sets the real value) — where: `frontend/vite.config.ts`
- scope: the contract's context-based `useCart` is split so the context and hook live in `useCart.ts` and `CartProvider.tsx` imports them, to satisfy the react-refresh lint rule; `CartContext` is exported so component tests can inject state — where: `frontend/src/features/cart/useCart.ts`
- reinterpretation: the provider tracks each request with a sequence number and applies a response unless a later-issued request already applied. A failed latest request therefore doesn't discard an earlier successful response — where: `frontend/src/features/cart/CartProvider.tsx`
- scope: the proxy test is `frontend/src/features/cart/viteProxy.test.ts`, which sits inside the `*.test.ts*` glob in the `touch:` list — where: T3
- default: mutation failures reject with a generic `Error('Cart request failed: <status>')`, so callers can't tell a 400 limit error from a 404 — where: `frontend/src/features/cart/api.ts`
- scope: Prettier was run on `src/` and rewrote the style of the files I had just written (arrow-function parentheses, line wrapping), so those files use the repo's `.prettierrc` — where: `frontend/src/`
- assumption: the failure indicator is the accessible name "Cart, count unavailable" plus a decorative `!`, with no separate visible message — where: `CartBadge.tsx`

## QE fix round 1 (D1) · backend-dev · 2026-12-04
- scope: fixed at the class level (`required: true` plus `HTTPException` pass-through in `errorHandler`) rather than a per-route hook — why: one cause covers all three inputs and any future JSON route — where: `backend/src/routes/cart.ts`, `backend/src/middleware/error-handler.ts`
- reinterpretation: 4xx `HTTPException` returns `{ error: message }` with its own status, but 415 is mapped to 400 — why: QE requires 400 for `text/plain`, and Hono emits 415 — where: `backend/src/middleware/error-handler.ts`
- assumption: an unparseable body gets `{ error: <string> }` without `issues`, not the `Validation failed` shape — why: there is no Zod issue list to report, and the QE brief allowed it — where: `backend/src/routes/cart.test.ts`
- scope: existing error-handler tests are untouched and still green (three tests added) — where: `backend/src/middleware/error-handler.test.ts`
- deferred: no integration-lane case for malformed bodies, and the OpenAPI doc still declares only a 400 response with the validation or limit shape, not the plain `{ error: string }` — where: `backend/src/routes/cart.ts`

## QE fix round 2 (CI mutation) · backend-dev · 2026-12-04
- assumption: added devDependency `@electric-sql/pglite` ^0.6.1 — the only way to run the real Drizzle repository and migrations in the no-DB, no-Docker lane; a hand-rolled fake of the Drizzle chain would only assert SQL-builder structure — where: `backend/package.json`, `cart-repository.test.ts`
- scope: `pnpm add` re-sorted the keys in `package.json` dependencies; kept rather than hand-reverted — where: `backend/package.json`
- assumption: the PGlite drizzle instance is cast to `Database` in the test, because the repository is typed to the postgres-js driver — where: `cart-repository.test.ts`
- scope: no concurrency test in the default lane (single connection); the integration test keeps that — where: `cart-repository.test.ts`
- scope: the remaining 12 survivors were not targeted — where: QE round 2
