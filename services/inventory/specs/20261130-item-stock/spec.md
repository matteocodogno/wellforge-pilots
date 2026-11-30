---
id: 20261130
slug: item-stock
status: done
done: 2026-11-30
rigor: mvp
created: 2026-11-30
approved: 2026-11-30
approved_by: pilot operator (B-01; the owner delegated the pilot features' gates)
---

# Item stock tracking

## Problem
The inventory service today exposes only a health route (`core/api.py:20`); it holds no
stock data. Whoever manages stock cannot record which Items exist or how many units are on
hand, and cannot see which Items are running low. This feature adds the minimum: record
Items, list them, and ask which ones are low on stock.

## User stories
### US-1: Create an Item
As a stock manager, I want to create an Item with a name, a SKU and a quantity, so that its
stock is recorded.

**Acceptance criteria:**
- AC-1.1: Given no Item with SKU `A-1` exists, when `POST /items` is sent with `{"name": "Bolt", "sku": "A-1", "quantity": 10}`, then the response is 201 and the body contains `id`, `name`, `sku` and `quantity` with the submitted values.
- AC-1.2: Given an Item with SKU `A-1` exists, when `POST /items` is sent with `sku` `A-1`, then the response is 409 with body `{"error": "conflict", "message": <text naming the SKU>}` and no second Item is stored.
- AC-1.3: Given any state, when `POST /items` is sent with `quantity` `-1`, then the response is 400 with `error` = `validation_failed` and no Item is stored.
- AC-1.4: Given any state, when `POST /items` is sent with `quantity` `0`, then the response is 201 (zero is valid).
- AC-1.5: Given any state, when `POST /items` omits `name`, `sku` or `quantity`, or sends `name` or `sku` as an empty string, or `quantity` as a non-integer (e.g. `"abc"` or `1.5`), then the response is 400 with `error` = `validation_failed`.
- AC-1.6: Given an Item with SKU `A-1` exists, when `POST /items` is sent with SKU `a-1`, then the response is 201 (SKU uniqueness is case-sensitive; see decisions).

### US-2: List Items
As a stock manager, I want to list all Items, so that I can see current stock.

**Acceptance criteria:**
- AC-2.1: Given no Items exist, when `GET /items` is called, then the response is 200 with body `[]`.
- AC-2.2: Given Items exist, when `GET /items` is called, then the response is 200 with a JSON array containing every Item as `{id, name, sku, quantity}`, ordered by `id` ascending.

### US-3: Find low-stock Items
As a stock manager, I want to list the Items whose quantity is below a threshold, so that I
know what to restock.

**Acceptance criteria:**
- AC-3.1: Given Items with quantities 2, 5 and 9, when `GET /items/low-stock` is called without `threshold`, then the response is 200 and contains only the Item with quantity 2 (default threshold is 5; the comparison is strictly less than).
- AC-3.2: Given Items with quantities 2, 5 and 9, when `GET /items/low-stock?threshold=10` is called, then the response is 200 and contains all three Items.
- AC-3.3: Given an Item with quantity 5, when `GET /items/low-stock?threshold=5` is called, then that Item is not in the response.
- AC-3.4: Given an Item with quantity 0, when `GET /items/low-stock?threshold=1` is called, then that Item is in the response.
- AC-3.5: Given no Item is below the threshold, when `GET /items/low-stock` is called, then the response is 200 with body `[]`.
- AC-3.6: Given any state, when `GET /items/low-stock?threshold=0` is called, then the response is 200 with body `[]` (no quantity is below 0).
- AC-3.7: Given any state, when `GET /items/low-stock?threshold=-1` or `threshold=abc` or `threshold=` (empty) is called, then the response is 400 with `error` = `validation_failed`.
- AC-3.8: Given Items below the threshold, when `GET /items/low-stock` is called, then each is shaped `{id, name, sku, quantity}` and the list is ordered by `quantity` ascending, then `id` ascending.
- AC-3.9: Given the route `/items/low-stock`, when it is called, then it is served as the low-stock listing and never interpreted as an Item identifier.

## Constraints
Stated by the caller, verbatim: Django + Django Ninja, PostgreSQL through the Django ORM; errors use the shape `{"error": …, "message": …}` via `AppError` subclasses in `core/errors.py` (project `AGENTS.md`). Schema-level validation failures already return 400 `validation_failed` with an `issues` list (`core/errors.py:34`, `config/api.py:34`).

## Decisions made without the user (pilot run)
- Create returns 201 with the stored Item; a duplicate SKU returns 409 `conflict`. `core/errors.py` has no 409 error today (only 404 and 400); a new `AppError` subclass is implied, which the plan decides.
- Validation failures return 400 (the service's existing shape), not 422.
- SKU matching is case-sensitive and is stored exactly as submitted (no trimming or normalization). Whitespace-only values are not specially handled.
- `threshold` is a non-negative integer; default 5.
- `GET /items` is unpaginated and ordered by `id`.
- Concurrent creates of the same SKU yield exactly one 201 and one 409 (never a 500); the uniqueness is the data's guarantee, not only a pre-check.

## Non-goals
- Update, delete, or fetch-by-id of an Item: not requested; quantity changes (stock movements) are a later feature.
- Authentication and authorization: the service has none today.
- Pagination, filtering and sorting options on `GET /items`: deferred; list size is assumed small.
- Maximum lengths and upper bounds for `name`, `sku` and `quantity`: deferred (edge case); limits will be whatever the storage type allows.
- Per-Item reorder levels: the threshold is a single request parameter.
- SKU format rules and case-insensitive uniqueness: deferred.

## Open questions
- [x] Should SKU uniqueness be case-insensitive (`A-1` equals `a-1`)? Assumed case-sensitive (AC-1.6); change if the business treats them as the same product. — accepted as risk at approval: case-sensitive
