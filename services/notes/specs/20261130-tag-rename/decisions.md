# Decisions — Rename a tag across all notes

Choices the agents made that the spec, plan and tasks did not dictate. Disagree with one?
It is drift: amend the spec/plan and re-sync tasks — do not quietly edit the code.

## T1, T2 · backend-dev · 2026-11-30
- default: stubbed `renameTag` to return 0 for the first red so it failed on the assertion rather than on a missing method — why: the TDD right-red rule — where: `src/notes.ts` (stub replaced in the same task)
- default: the API tests use `seed`, `all` and `tagsOf` helpers local to the new `describe` — why: plan rule 2 and the `all()` snapshot idea; the existing tests have no shared helpers — where: `test/app.test.ts`
- default: added `import type { Express } from "express"` to the test file for the helper signatures — why: typed helpers, type-only import so no runtime change — where: `test/app.test.ts`
- default: AC-4.1 and AC-4.2 are looped inside one test each (`it` with a loop and a labelled message) instead of `it.each` — why: keeps per-case failure messages via the `expect(..., message)` form and one test per AC row; the plan allowed either — where: `test/app.test.ts`
- default: a one-line comment marks the `f === t` guard as load-bearing and points to R1 — why: stops a later cleanup from removing it — where: `src/notes.ts`
- assumption: README change is only the endpoint appended to the existing endpoints line — why: the plan asked only for the endpoint to be listed — where: `README.md`
