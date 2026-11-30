# Decisions — Item stock tracking

Choices the agents made that the spec, plan and tasks did not dictate. Disagree with one?
It is drift: amend the spec/plan and re-sync tasks — do not quietly edit the code.

## T1–T3 · backend-dev · 2026-11-30
- scope: logic kept in `stock/api.py`, no `services.py` — why: touch lists name only `stock/api.py`; mvp has no mutation gate — where: T2, T3
- assumption: only a Postgres `UniqueViolation` maps to 409; any other `IntegrityError` re-raises (→ 500) — why: so a check-constraint violation is not mislabelled as a SKU conflict — where: `stock/api.py`
- assumption: `quantity` validated with pydantic `strict=True`, so the string `"5"` is also rejected (not only `"abc"`/`1.5`) — why: AC-1.5 requires non-integers fail; strict is the simplest guarantee — where: `stock/schemas.py`
- default: `threshold` is `Annotated[int, Query(ge=0)] = 5` — why: the contract says int, ge=0, default 5 — where: `stock/api.py`
- assumption: `ConflictError` raised through the existing `AppError` handler; no new handler added — why: `config/api.py` already maps every `AppError` — where: `core/errors.py`
- default: `Item.__str__` returns the SKU — why: ruff DJ008 requires a `__str__` — where: `stock/models.py`
