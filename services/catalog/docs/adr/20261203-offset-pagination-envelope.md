# 20261203 — Offset pagination envelope for list endpoints

**Date:** 2026-12-03  
**Status:** Accepted  
**Deciders:** Maintainer (approved `specs/20261203-product-name-prefix-search/plan.md` on 2026-12-03)  
**Project:** catalog (WellForge pilot wf003)

---

## Context

Product search is the service's first list endpoint. The UI needs page numbers, a "Page X of Y" display, and a Previous/Next control that can go to a given page, so the response must carry totals. Any list endpoint added later will copy whatever this one does, and clients will depend on it once it ships. The spec requires that a page past the end is not an error, and that the list is stable across pages.

## Decision

We will return list endpoints as `{ items, page, size, totalElements, totalPages }`, with `page` zero-based, `size` bounded and echoed, a page past the end returned as `200` with `items: []` and the real totals, and `totalPages = ceil(totalElements / size)` (`0` when there are no matches). The envelope and these rules are the convention for every list endpoint in this service.

## Failure shape

**What class of mistake does this prevent?** A convention that was never decided gets decided implicitly by the first endpoint that needs it, and everything after copies it. The implicit choices are the index base (zero or one), what a page past the end means (error, empty, or clamped), whether the total is exact, and which field names carry the paging state. Each of these is cheap to pick and expensive to change once a client depends on it. A second endpoint then differs from the first in one of these details, and the client breaks only on that endpoint.

The symmetric cases are the ones that get missed:
- **Request vs response:** the client sends a page number in one base and the server reads it in another. The request parameter and the echoed `page` field must use the same base, or the mismatch is off by one with no error.
- **Producer vs consumer:** a client that clamps the page number itself, or computes `totalPages` from partial data, decides a rule the server also decides. Whichever side owns the rule, the other must not duplicate it.
- **Past-end: error vs empty:** a server that returns `404` for a page past the end and a client that treats `200` with no items as "end of list" disagree in exactly this case, and the disagreement only shows at the last page.
- **Count vs page:** `totalElements` and `items` computed from different snapshots. A total that is one write behind the items is a contract violation with no error to show for it.

Recognise it by: a new list endpoint whose wrapper, page base, or past-end behaviour differs from the existing one; a framework's own page type serialised directly into a response; a count and a page query issued separately while writes can happen between them; and a client-side computation of `totalPages` or clamping of `page`.

## Options considered

### Option A — `{ items, page, size, totalElements, totalPages }`, zero-based, past-end is `200` empty (chosen)
Offset paging with `LIMIT`/`OFFSET`, a separate count query, and a fixed envelope.

**Pros:**
- Supports page numbers, totals, and "Page X of Y" directly.
- Past-end is a valid, empty answer, so clients need no special case for the last page.
- Field names and meanings are the same for every list endpoint.

**Cons:**
- Each request runs a count query, which costs more as the table grows.
- Deep offsets cost an index walk over every skipped row.
- Totals and items come from two statements and can disagree if writes occur between them.

### Option B — keyset (cursor) pagination (rejected)
**Pros:**
- Stable under concurrent writes; constant cost at any depth.

**Cons:**
- Cannot provide `totalElements`, `totalPages`, or jumps to an arbitrary page number, all of which the spec requires.

### Option C — Spring Data `Page` serialised as JSON (rejected)
**Pros:**
- Idiomatic in Spring; no hand-written envelope.

**Cons:**
- Spring Data is not on the classpath of this service.
- Its JSON shape is not a stable contract across versions, so clients would depend on something the framework may change.

## Consequences

**Positive:**
- Every list endpoint has one shape, one index base, and one past-end behaviour; clients write one pager.
- The envelope is explicit, so it can be tested field by field.

**Negative / trade-offs:**
- Each list endpoint pays for a count query. An endpoint whose count is expensive needs its own decision, recorded as an ADR, rather than a silent change to this envelope.
- The page size bound (1..100 for product search) is a per-endpoint rule; the envelope does not carry it. Each endpoint sets its own bound in its parser.

**Risks:**
- **R10, total and items from different snapshots:** harmless while no write path exists, since the two statements cannot disagree. Once an import or write feature lands, `totalElements` can be briefly off. Mitigation: revisit in that feature, where a single-statement variant (count as a window or lateral sub-select) is the recorded alternative.
- **Future list endpoint drifts from the envelope:** mitigation is that this ADR is referenced from the service's project context, so the next endpoint is written against it.

---

*This ADR was generated during a WellForge spec-driven session. Review and amend before committing.*
