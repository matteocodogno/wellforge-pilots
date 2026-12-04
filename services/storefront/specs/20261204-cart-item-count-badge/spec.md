---
id: 20261204
slug: cart-item-count-badge
status: draft
rigor: mvp
created: 2026-12-04
---

# Cart item count badge

## Problem
A shopper has no indication of how much is in their cart: the storefront renders only a
placeholder home page (`frontend/src/App.tsx:3-5`, `frontend/src/features/home/HomePage.tsx:3-11`),
with no header at all. The backend mounts only the `/health` route
(`backend/src/routes/index.ts:10`) and the database schema is empty
(`backend/src/db/schema/index.ts:4`), so there is today no cart, no cart API, no product
catalog and no user/session/auth concept (a repo-wide search of `backend/src` and
`frontend/src` for cart, session, auth and header finds nothing). The feature therefore has
to introduce the smallest cart the badge can be backed by, and a header to host the badge.

## Constraints
- Caller's wording: the badge is "backed by the API" (the count comes from the backend, not
  from frontend-only state).
- Project conventions from `AGENTS.md` apply (recorded, not elaborated here).

## User stories

### US-1: Anonymous current cart
As a shopper, I want the storefront to remember my cart without my signing in, so that the
badge reflects my own cart.

**Acceptance criteria:**
- AC-1.1: Given a client with no cart identity, when it first requests its cart, then the
  API creates an empty cart, returns an identifier for it, and the response reports a count of 0.
- AC-1.2: Given a client holding a valid cart identifier, when it requests its cart, then it
  receives that same cart and not a new one.
- AC-1.3: Given a client presenting an unknown or malformed cart identifier, when it requests
  its cart, then the API responds with a 4xx error (or a new empty cart per the answer to
  open question 1) and never returns another shopper's cart.
- AC-1.4: Given a shopper who reloads the page in the same browser, when the header loads,
  then the badge shows the count of the same cart as before the reload.

### US-2: Cart count from the API
As a shopper, I want the cart count served by the API, so that the badge is always the
server's truth.

**Acceptance criteria:**
- AC-2.1: Given a cart with lines of quantities 2 and 3, when the cart is requested, then the
  reported item count is 5 (sum of quantities, not number of lines).
- AC-2.2: Given an empty cart, when the cart is requested, then the item count is 0.
- AC-2.3: Given a valid request to add a line (opaque product reference and integer quantity
  >= 1), when it succeeds, then the item count increases by that quantity; adding a reference
  already in the cart increases that line's quantity rather than creating a second line.
- AC-2.4: Given a cart containing a line, when a request removes that line, then the item
  count decreases by that line's quantity; removing a line not in the cart is a 404.
- AC-2.5: Given an add request with quantity 0, negative, non-integer, or missing, when it is
  sent, then the API responds `400 { error: "Validation failed", issues }` and the cart is
  unchanged.
- AC-2.6: The new endpoints appear in `/openapi.json` with their request and response schemas.

### US-3: Badge in the header
As a shopper, I want a badge in the storefront header showing how many items are in my cart,
so that I see my cart size on every page.

**Acceptance criteria:**
- AC-3.1: Given any page of the storefront, when it renders, then a header containing the
  cart badge is present.
- AC-3.2: Given a cart with count 0, when the badge renders, then the numeric badge is not
  shown (recommended; see open question 3) while the cart control remains in the header.
- AC-3.3: Given a cart with count between 1 and 99, when the badge renders, then it shows that
  exact number.
- AC-3.4: Given a cart with count 100 or more, when the badge renders, then it shows `99+`.
- AC-3.5: Given the count request is in flight, when the badge renders, then no number is
  shown (no flash of `0`) and the control indicates a loading state to assistive tech
  (e.g. `aria-busy`).
- AC-3.6: Given the count request fails (network error or 5xx), when the badge renders, then
  no number is shown, the header and rest of the page still render, and a failure indicator
  with accessible text is available; the failure does not throw to the page.
- AC-3.7: Given a count of N, when the control is read by assistive technology, then its
  accessible name announces the real count, e.g. "Cart, 3 items" ("Cart, 1 item" for 1,
  "Cart, empty" for 0), and for counts of 100 or more it announces the actual number, not "99+".
- AC-3.8: Given the badge's count changes while the page is open, when the new count renders,
  then the change is announced through a polite live region.

### US-4: Badge stays in sync
As a shopper, I want the badge to update when I add or remove items, so that it never shows a
stale number.

**Acceptance criteria:**
- AC-4.1: Given the badge shows N, when the app performs a successful add of quantity q via
  its cart mutation hook, then without a page reload the badge shows N+q.
- AC-4.2: Given the badge shows N, when the app performs a successful removal of a line of
  quantity q, then without a page reload the badge shows N-q.
- AC-4.3: Given an add or remove request fails, when the failure is returned, then the badge
  keeps the last server-confirmed count (no optimistic drift) and the failure is surfaced to
  the caller of the mutation.
- AC-4.4: Given two mutations are sent in quick succession, when both succeed, then the badge
  finally shows the server's count after the last one.

## Non-goals
- Product catalog, product pages, prices, totals, stock: only an opaque product reference is
  stored; no product table is introduced.
- User-facing add/remove-to-cart buttons or a cart page/drawer: no products exist to attach them
  to. The deliverable is the API plus a frontend mutation hook (exercised by tests) that
  future product UI will call.
- Accounts, login, and merging an anonymous cart into a user cart.
- Cross-tab and cross-device sync, polling, websockets: sync is within one tab through the
  app's own mutations (recommended; see open question 4). Another tab shows the new count on
  its next load.
- Cart expiry, cleanup, abandoned-cart handling, quantity update (set to n) endpoint.
- Rate limiting and abuse protection of cart creation (deferred edge case).
- Localisation of the badge text beyond the English strings above.

## Open questions
- [ ] 1. How is "the current cart" identified without auth? Recommended: server-issued opaque
  cart id stored in an `HttpOnly`, `SameSite=Lax` cookie set by the API; an unknown or
  malformed id gets a fresh empty cart rather than an error (this would soften AC-1.3 to "new
  empty cart"). Alternative: id in `localStorage` sent as a header (simpler cross-origin with
  the Vite dev server on another port, but readable by scripts). — owner: human + architect
- [ ] 2. What counts as "number of items"? Recommended: sum of quantities (AC-2.1), the usual
  badge meaning. Alternative: number of distinct lines. — owner: human
- [ ] 3. Zero items: hide the number or show "0"? Recommended: hide the number, keep the cart
  icon/control (AC-3.2). — owner: human
- [ ] 4. Meaning of "kept in sync": Recommended: same tab, driven by the app's own add/remove
  mutations (US-4); cross-tab and cross-device are out. Alternative: also refetch on window
  focus. — owner: human
- [ ] 5. Is add/remove UI in scope? Recommended: no, API plus mutation hook only, because no
  product exists to add (non-goals). If the human wants a visible way to try it, a small
  follow-up spec with the catalog is better than stubbing buttons here. — owner: human
- [ ] 6. Cap on cart size (max quantity per line, max lines) so the count cannot overflow?
  Recommended: reject quantity above 99 per request and total count above 9999 with a 400;
  deferred if not wanted at mvp. — owner: human
- [ ] 7. The header is new (the app has none): is a minimal header with the app name and the
  cart control acceptable, with no navigation? Recommended: yes. — owner: human
- [ ] 8. Cookie vs. cross-origin: the frontend and API run on different origins in dev
  (`config.apiBaseUrl` in `frontend/src/features/home/HomePage.tsx:8`); whether credentialed
  CORS is acceptable is unverified and belongs to the plan. — owner: architect
