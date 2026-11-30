---
spec: 20261130
generated: 2026-11-30
synced: 2026-11-30
---

# Tasks: Item stock tracking

## Architecture notes
- Components: new Django app `stock/` (one app per bounded area, AGENTS.md) with `models.py`,
  `schemas.py`, `api.py` (Ninja `Router`), `migrations/`; registered in `INSTALLED_APPS` and
  mounted in `config/api.py` (`api.add_router("", stock_router)`). New `ConflictError` in
  `core/errors.py` (`status = 409`, `code = "conflict"`).
- Data model: `Item(id: BigAutoField, name: CharField(max_length=255), sku: CharField(max_length=255, unique=True), quantity: PositiveIntegerField)`
  plus a named `CheckConstraint(quantity >= 0)`. Uniqueness and non-negativity are database
  guarantees (AC-1.2 concurrent case), not only schema checks. One migration `stock/migrations/0001_initial.py`.
- Contracts:
  - `POST /items` body `ItemIn {name: str (min_length 1), sku: str (min_length 1), quantity: int (ge 0, strict — rejects 1.5 and "abc")}`
    → `201 ItemOut {id: int, name: str, sku: str, quantity: int}`;
    `409 {"error": "conflict", "message": "item with sku '<sku>' already exists"}` — raised by catching
    `IntegrityError` on the insert inside `transaction.atomic()` (no pre-check-only);
    `400 {"error": "validation_failed", "message": …, "issues": […]}` from the existing handler.
  - `GET /items` → `200 list[ItemOut]` ordered by `id` asc.
  - `GET /items/low-stock?threshold=N` → `200 list[ItemOut]` where `quantity < N`, ordered by
    `quantity`, then `id`. `N`: int, `ge=0`, default 5. `threshold=-1|abc|<empty>` → 400
    `validation_failed`. Note: verify that an empty `threshold=` yields 400, not the default
    (Ninja may treat it as absent) — AC-3.7 requires 400.
  - Every route declares its response schemas (`response={201: ItemOut, 409: ErrorOut, 400: ErrorOut}` or equivalent) so `/openapi.json` is the contract.
- Tests: route tests that need the database go to the integration lane (`tests/integration/`,
  marker `integration`, Testcontainers Postgres); pure schema/validation tests may live in
  the default no-DB lane.
- Deferred: field length/upper bounds beyond the column type, case-insensitive SKU,
  pagination, update/delete (spec non-goals).

## Tasks

- [x] T1: Add the `stock` app, `Item` model + migration, and `ConflictError` — refs: US-1, AC-1.2, AC-1.3, AC-1.6 — deps: none
  - touch: `stock/*`, `stock/migrations/*`, `config/settings.py`, `core/errors.py`, `tests/test_errors.py`
  - done when: `mise run db:makemigrations` reports no changes after the committed migration; a test shows `ConflictError` renders 409 `{"error": "conflict", …}`; `mise run lint` green.
- [x] T2: `POST /items` and `GET /items` — refs: US-1, US-2, AC-1.1–AC-1.6, AC-2.1, AC-2.2 — deps: T1
  - touch: `stock/api.py`, `stock/schemas.py`, `config/api.py`, `tests/integration/test_items.py`, `tests/test_item_schemas.py`
  - done when: one test per AC-1.x / AC-2.x passes (integration lane for DB-backed ones), including duplicate SKU → 409 with no second row.
- [ ] T3: `GET /items/low-stock` — refs: US-3, AC-3.1–AC-3.9 — deps: T2
  - touch: `stock/api.py`, `tests/integration/test_low_stock.py`
  - done when: one test per AC-3.x passes, including `threshold=` (empty) → 400 and `/items/low-stock` never treated as an id.
