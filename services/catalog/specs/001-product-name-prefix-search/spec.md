---
id: "001"
slug: product-name-prefix-search
status: draft
rigor: production
created: 2026-12-03
---

# Product search by name prefix

## Problem
Catalog has no way to find a product: there is no product data and no search capability, in either the backend or the UI. The backend contains only shared infrastructure (`backend/src/main/kotlin/com/example/catalog/common/`, no product package) and the only Postgres migration is an empty placeholder with commented-out examples (`backend/src/main/resources/db/changelog/changes/001-init-postgres.sql:1-11`). The frontend has a single route, `/`, rendering a title and scaffold placeholder text (`frontend/src/lib/router.ts:7-11`, `frontend/src/features/home/HomePage.tsx:4-11`). A person who knows how a product name begins cannot locate that product, and callers have no endpoint to ask for it. This feature gives them one narrow capability: type the beginning of a name, get the matching products back, a page at a time.

## Definitions
- **Product** (for this feature): the minimal thing a search can return, an identifier (`id`) and a `name`. No other attribute (price, description, stock, category, image) is part of this feature. Names are not unique.
- **Prefix**: the text the user typed, after leading and trailing whitespace is removed ("trimmed"). A product matches when its name starts with the prefix, ignoring letter case.
- **Page**: a zero-based slice of the ordered matches. `page` is the zero-based index, `size` the maximum number of items per page.

## Constraints
None supplied by the caller. The existing error body shape `{ "message": <string> }` and status mapping (validation 400, unexpected 500 with message `Internal error`) are current behavior of the service (`backend/src/main/kotlin/com/example/catalog/common/web/GlobalExceptionHandler.kt:15-46`) and are reused, not redefined, by this feature.

## User stories

### US-1: Search products by name prefix (API)
As an API consumer, I want to request the products whose name starts with a given prefix, so that I can find a product knowing only how its name begins.

**Acceptance criteria:**
- AC-1.1: Given products named "Apple Watch", "apple pie" and "Pineapple", when `GET /api/products/search?prefix=app` is called, then the response is 200 and the items are exactly "Apple Watch" and "apple pie".
- AC-1.2: Given the same products, when the prefix is `Apple Watch` (the full name) or `apple watch`, then "Apple Watch" is returned: a name that equals the prefix is a match.
- AC-1.3: Given the same products, when the prefix is sent as `APP`, `app` or `aPp`, then all three responses contain exactly the same items in the same order.
- AC-1.4: Given a product named "Pineapple", when the prefix is `apple`, then "Pineapple" is not returned: a prefix matches only at the start of the name, never in the middle.
- AC-1.5: Given matches exist, when the response is returned, then items are ordered by name ascending, compared ignoring letter case, with ties (equal names ignoring case) ordered by `id` ascending, and the order is identical across repeated calls and across pages (no product appears twice or is skipped when paging through all pages).
- AC-1.6: Given at least one match, when the response is returned, then its body is `{ "items": [{ "id", "name" }...], "page", "size", "totalElements", "totalPages" }`, where `page` and `size` echo the values applied (including defaults) and `totalElements` is the number of all matches across all pages.
- AC-1.7: Given no product name starts with the prefix (including when no products exist at all), when the search is called, then the response is 200 with `items` empty, `totalElements` 0 and `totalPages` 0; it is not a 404.
- AC-1.8: Given a product named "100% Cotton" and one named "100 Cotton", when the prefix is `100%`, then only "100% Cotton" is returned; likewise `_` and `\` in a prefix match only those literal characters, never act as wildcards or escapes.
- AC-1.9: Given a product named "Apple Watch", when the prefix is sent as `  apple  ` (with surrounding spaces), then "Apple Watch" is returned: surrounding whitespace is trimmed, while whitespace inside the prefix (`apple w`) is significant.
- AC-1.10: Given 45 matching products and no `page`/`size` supplied, when the search is called, then `page` is 0, `size` is 20, 20 items are returned, `totalElements` is 45 and `totalPages` is 3.

### US-2: Reject invalid search input (API)
As an API consumer, I want clear, consistent rejections of invalid input, so that I can correct my request and so that the endpoint cannot be used to run unbounded queries.

**Acceptance criteria:**
- AC-2.1: Given no `prefix` parameter, when the search is called, then the response is 400 and the body is `{ "message": <string> }` where the message names `prefix`.
- AC-2.2: Given a `prefix` that is empty or only whitespace, when the search is called, then the response is 400 with the same body shape, and no match listing is returned (an empty prefix is not a "list everything" request).
- AC-2.3: Given a prefix of exactly 100 characters after trimming, when the search is called, then it is accepted (200); given 101 characters after trimming, then the response is 400 with a message naming `prefix`. (Bound is the recommended default of Q2.)
- AC-2.4: Given `size` of 1 or 100, when the search is called, then it is accepted (200); given `size` 0, -1, 101, or a non-integer such as `abc` or `2.5`, then the response is 400 with a message naming `size`.
- AC-2.5: Given `page` 0, when the search is called, then it is accepted; given `page` -1 or a non-integer such as `abc`, then the response is 400 with a message naming `page`.
- AC-2.6: Given several invalid parameters in one request, when the search is called, then the response is a single 400 whose message names at least the first invalid parameter in the order `prefix`, `page`, `size` (the response is never a 200 and never a 500).
- AC-2.7: Given 45 matches and `size=20`, when `page=3` (past the last page) is requested, then the response is 200 with `items` empty, `page` 3, `totalElements` 45 and `totalPages` 3; it is not a 400 or 404.
- AC-2.8: Given any 400 response from this endpoint, when the body is inspected, then it contains only the `message` field and no stack trace, class name, SQL or internal identifiers.
- AC-2.9: Given the data store is unavailable or the query fails unexpectedly, when the search is called, then the response is 500 with body `{ "message": "Internal error" }`, and the failure detail is logged but not returned.

### US-3: Search box with result states (frontend)
As a catalog user, I want a search box that shows me matching products as I type, so that I can find a product without knowing an exact name.

**Acceptance criteria:**
- AC-3.1: Given the user opens the app at `/`, when the page renders, then a search input with an accessible label (for example "Search products by name") is visible and focused-able by keyboard, and no search request has been sent (idle state, with a short hint explaining the search starts at the beginning of a name).
- AC-3.2: Given the idle state, when the input is empty or contains only whitespace, then no request is sent and the idle hint is shown instead of results, an error, or an empty-result message.
- AC-3.3: Given the user types characters, when 300 ms pass without another keystroke, then exactly one request is sent for the trimmed text at that moment; when several keystrokes arrive less than 300 ms apart, then only one request is sent, for the final text, and none for the intermediate text.
- AC-3.4: Given a request is in flight, when the user waits, then a loading indicator exposed to assistive technology (a status/busy announcement) is shown and no results, empty message or error message is shown at the same time.
- AC-3.5: Given a successful response with items, when it arrives, then the product names are listed in the order returned by the API, together with the total number of matches (for example "45 products").
- AC-3.6: Given a successful response with no items for the first page, when it arrives, then an empty-state message that includes the searched prefix is shown (for example `No products start with "xyz"`), and no pagination controls are shown.
- AC-3.7: Given the request fails (network failure, or a non-2xx response including 400 and 500), when the failure is detected, then an error message and a "Retry" button are shown, no stale results from a previous search remain visible, and activating "Retry" sends the same request again and returns to the loading state.
- AC-3.8: Given two requests were sent in succession (the user kept typing), when the response to the older one arrives after the response to the newer one or while the newer one is pending, then the older response is never displayed: what is shown always corresponds to the text currently in the input.
- AC-3.9: Given results, an error or an empty state is shown, when the user clears the input (or deletes it down to whitespace), then any pending debounce and in-flight request is discarded and the idle state is shown.
- AC-3.10: Given the input, when the user types more than 100 characters, then the input does not accept characters beyond 100, so a request that breaks the API bound cannot be produced from the UI.
- AC-3.11: Given a prefix containing characters such as `%`, `&`, `#`, `+` or a non-ASCII letter, when the request is sent, then the prefix reaches the API intact (correctly encoded) and the matching product is displayed.

### US-4: Page through results (frontend)
As a catalog user, I want to move between pages of results, so that I can browse a long list of matches without it all loading at once.

**Acceptance criteria:**
- AC-4.1: Given a successful response whose `totalPages` is greater than 1, when results are shown, then pagination controls are shown with a "Previous" and a "Next" action and the position as "Page X of Y" where X is 1-based (the API's `page` 0 is displayed as "Page 1"); given `totalPages` of 1 or less, then no pagination controls are shown.
- AC-4.2: Given the user is on the first page, when pagination controls are shown, then "Previous" is disabled; given the user is on the last page, then "Next" is disabled.
- AC-4.3: Given the user is on page X of Y with X < Y, when "Next" is activated, then a request is sent for the same prefix with `page` equal to the current page index plus one, and the loading state is shown until it resolves; "Previous" requests the index minus one in the same way.
- AC-4.4: Given the user is on a page after the first, when the text in the search input changes and a new search is sent, then it is sent with `page` 0 and the display returns to "Page 1".
- AC-4.5: Given a page request is in flight, when the user looks at the controls, then "Previous" and "Next" are disabled so that overlapping page requests cannot be produced by clicking.
- AC-4.6: Given the user pages to a page and the request fails, when the error state is shown and "Retry" is activated, then the request for that same page (not page 1) is sent again.
- AC-4.7: Given the user navigates by page, when requests are sent, then each carries the default page size (20), which the user cannot change in this feature.

## Non-goals
- Creating, editing, importing or deleting products. The only product data needed is what the search reads; how real catalog data gets in is a separate feature (see Q1).
- Product attributes beyond `id` and `name` (price, description, images, stock, categories), and any product detail page; result rows are not links.
- Matching other than at the start of the name: no substring ("contains"), fuzzy, typo-tolerant, phonetic, synonym or full-text search, and no relevance ranking.
- Accent/diacritic folding ("e" matching "è"): only letter case is ignored (see Q3).
- Searching fields other than `name`, filtering, faceting, or choosing the sort order.
- Autocomplete/suggestion dropdowns, search history, highlighting the matched prefix in results, and URL-synced search state (the prefix and page are not required to survive a reload or be shareable by link).
- A user-selectable page size, infinite scroll, and jumping to an arbitrary page number.
- Authentication, authorization, rate limiting or caching of the endpoint.
- Internationalisation of UI text (single language, matching the existing scaffold) and visual design beyond using the project's existing UI components.

## Open questions
- [ ] Q1: Where do products come from? The service has no product data today (`001-init-postgres.sql` is a placeholder), and this spec bans a write path. Recommended default: this feature introduces the minimal persisted product (`id`, `name`) it must search, with no create/update API; automated tests insert their own products, and a small sample data set for local development is optional and out of the acceptance criteria. Alternative: a separate "product catalog" feature lands first and this one is re-based on it. — owner: product owner / user
- [ ] Q2: Prefix bounds. Recommended default: 1 to 100 characters after trimming (single-character prefixes allowed, since users type incrementally; 100 is the assumed upper bound of a product name). Needs confirmation that no existing or planned product name exceeds 100 characters. — owner: user
- [ ] Q3: Case-insensitivity beyond ASCII and accents. Recommended default: letter case is ignored for all Unicode letters (for example "ÉCLAIR" matches "éclair"), but accents are NOT folded ("eclair" does not match "éclair"). If accent-insensitive search is wanted it is a separate story. — owner: user
- [ ] Q4: Scale and latency expectations. Recommended default: catalogue up to about 100,000 products and a search response within 300 ms at the 95th percentile on the project's standard environment. This decides whether the plan must provision for fast prefix lookup; no AC is written against the number until confirmed. — owner: user / architect
- [ ] Q5: Where the search box lives in the UI. Recommended default: on the existing home route `/`, below the title, replacing the scaffold placeholder text that is there today (`HomePage.tsx:7-9`); no new route or navigation. Alternative: a dedicated `/search` route. — owner: user
- [ ] Q6: Endpoint path and parameter names are written in the ACs as `GET /api/products/search` with `prefix`, `page` (zero-based), `size`. Confirm, or name the project's API convention if one exists. Recommended default: as written. — owner: user / architect
