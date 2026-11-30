---
spec: 20261130
generated: 2026-11-30
synced: 2026-11-30
---

# Tasks: Rename a tag across all notes

- [x] T1: Add `NoteStore.renameTag(from, to)` with unit tests (backend) — refs: US-1, US-2, US-3, AC-1.1, AC-1.2, AC-1.3, AC-1.4, AC-2.1, AC-2.2, AC-3.4 — deps: none
  - touch: `services/notes/src/notes.ts`, `services/notes/test/notes.test.ts`
  - done when: `describe("renameTag")` in `test/notes.test.ts` covers the unit rows of the plan's AC→test mapping (AC-1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 3.4 — incl. the `toBe` same-array check on untouched notes and the R1 guard), each written red first; `mise exec -- pnpm test`, `pnpm lint`, `pnpm typecheck` green.
- [x] T2: Add `POST /tags/:from/rename` route with API tests and README entry (backend) — refs: US-1, US-2, US-3, US-4, AC-1.1…AC-1.5, AC-2.1, AC-2.2, AC-3.1…AC-3.4, AC-4.1…AC-4.5 — deps: T1
  - touch: `services/notes/src/app.ts`, `services/notes/test/app.test.ts`, `services/notes/README.md`
  - done when: `describe("POST /tags/:from/rename")` in `test/app.test.ts` has an API test for every one of the 16 ACs plus the two extra contract rows (text/plain body, JSON array body) per the plan's mapping and test-author rules; README lists the endpoint; `mise exec -- pnpm test`, `pnpm lint`, `pnpm typecheck` green.
- [x] T3: All gates green, spec status → done (closing) — refs: all ACs — deps: T1, T2
  - touch: `services/notes/specs/20261130-tag-rename/*`
  - done when: QE PASS (`qe-report.md`), security review PASS, eval PASS (`eval-report.md`), `mise exec -- pnpm exec vitest run --coverage` lines ≥ 66 baseline, then `/wellforge:done` sets `status: done`.

<!-- Coverage: every AC → T2 (API proof of record); store-level ACs also → T1. Every task serves ≥1 AC.
     Overlaps: none between T1 and T2 (`touch:` disjoint); T2 depends on T1 (calls `renameTag`) — a sequential chain, no parallel batch.
     Not included: raising `coverage-lines-baseline` in the repo-root CI workflow (plan R6, optional; serves no AC). -->
