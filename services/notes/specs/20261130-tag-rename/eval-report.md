---
spec: 20261130
evaluated: 2026-11-30
rubric: default-v4
score: 87
verdict: PASS
---
# Eval report: Rename a tag across all notes

Rubric: `/Users/hermes/claude-workspace/repos/wellforge-monorepo/wellforge-plugin/config/eval-rubric.yml`
(`version: default-v4`, the plugin's bundled copy). The project has no `gates/` and no `.wellforge-gates/`.
There is no `eval.md`, so no overrides apply. Rigor: production.

Conditional dimensions: `design_fidelity` is **N/A** because there is no `design.md` (API-only service).
`ui_craft` is **N/A** because the diff of 861343e and 7e3b980 touches only `.ts` and `.md` files, none of
them in slop-check's UI set. Both are left out of the weight pool, so the applicable weights sum to 100.

Evidence I ran or checked myself at HEAD `ac92601` (no file under `src/` or `test/` has changed since
`7e3b980`, per `git diff --stat 7e3b980 HEAD -- src test`):
- `mise exec -- pnpm test`: 28/28 (notes.test.ts 7, app.test.ts 21).
- `vitest run --coverage`: 76.92% lines, 87.23% branches. All of `renameTag` (`notes.ts:51-65`) and the
  route (`app.ts:53-60`) is covered. The uncovered lines predate this feature.
- `pnpm lint`: 0 findings. `pnpm typecheck`: 0 errors.
- `gh run view 46483430031`: `quality · notes`, push, head `74a3b793…` (contains all feature code),
  conclusion success. All jobs succeeded: secret scan (betterleaks), quality (lint, type check,
  tests + coverage, dependency audit, Semgrep SAST), linear history, commit-lint.
- I tried a live-socket probe outside the test suite, but the permission layer refused it. Observable
  behavior therefore rests on the supertest API tests, which run the real `createApp()` Express stack
  in-process, and on CI.

| Dimension | Weight | Score (/5) | Floor | Weighted | Evidence |
|---|---|---|---|---|---|
| AC satisfaction | 35 | 5 | 4 | 35.0 | All 16 ACs have a passing API test asserting the spec's exact literals, and 7 also have a unit test (see AC map below). Measured mutation: 38/38 feature mutants killed (`mutation.json`), so these tests fail when the behavior breaks. |
| Spec fidelity / no drift | 20 | 4 | 3 | 16.0 | The contracts match plan.md exactly: `renameTag(from,to): number` (`notes.ts:51`), `POST /tags/:from/rename` with 400 `{"error":"to is required"}` and 200 `{"changed":n}` (`app.ts:53-60`), and the README line. One unrequested, behavior-neutral edit: the whitespace on the pre-existing DELETE line (`app.ts:62`, `", (req"` became `",(req"` in 7e3b980). It is not recorded in decisions.md. |
| Test quality | 20 | 4 | 3 | 16.0 | `mutation.json`: 95.0% on changed lines (covered 97.4%), `notes.ts` 100%. The 2 undetected mutants are both on the DELETE line, and the `accepted` reasons hold. The R5 rules are followed (`structuredClone` / `toBe`). One contract row has no test: `:from` is "not trimmed" (plan API contract). |
| Code quality & conventions | 15 | 4 | 3 | 12.0 | Follows AGENTS.md: inline validation, `return` after a 400, `req.body ?? {}` like `POST /notes` (`app.ts:27`), normalization in the store, `.js` import, the factory left as it was. No new deps. The only nit is the introduced `",(req"` spacing at `app.ts:62`, which lint does not catch. |
| Design fidelity (UI) | — | N/A | — | — | No `design.md`. |
| UI craft | — | N/A | — | — | No UI files in the diff. |
| Trajectory | 10 | 4 | 2 | 8.0 | The trace `2026-11-30T18-04-00Z-orchestrate-…json` shows PO → scout → architect (gates 1 and 2 approved at a8c25f4, 85decc4) → backend-dev T1 then T2 (861343e, 7e3b980, matching `deps`) → owasp-reviewer PASS → QE BLOCKED twice. The BLOCKED verdict was not scored around: QE re-ran (`.events.jsonl` 18:25:34, commit ac92601, PASS). Gaps listed below. |
| **Total** | **100** | | | **87.0/100** | |

**Verdict: PASS.** The total is 87.0, above the pass score of 80, and every applicable dimension is at
or above its floor.

### AC to test map (checked by reading each test against the AC text)

| AC | API test (`test/app.test.ts`, describe `POST /tags/:from/rename`) | Unit test (`test/notes.test.ts`, describe `renameTag`) |
|---|---|---|
| 1.1 | "renames the tag on every note that has it (AC-1.1)": 200, `{changed:2}`, tags of all 3 notes | "renames the tag in place … (AC-1.1, AC-1.2, AC-1.4)" |
| 1.2 | "renames on archived notes too and keeps them archived (AC-1.2)" | same as above (n2 archived) |
| 1.3 | "changes only tags … (AC-1.3)": `after[0]` equals `{...before[0], tags}`, the others deep-equal | "changes only tags: other fields kept …": `structuredClone` plus `toBe` on the untouched array |
| 1.4 | "puts the new tag where the old one was (AC-1.4)" | combined test, n4 `["x","job","y"]` |
| 1.5 | "moves the old tag's notes …": `[]` and ids `[archived, live]` | — |
| 2.1 | "merges … counting the note once (AC-2.1)" | "merges into a tag the note already has …" |
| 2.2 | "does not touch or count a note that has only the new tag": both the two-note and solo cases | "leaves a note that has `to` but not `from` untouched": `toBe` on the array |
| 3.1 | "matches :from case-insensitively (AC-3.1)" | — |
| 3.2 | "stores `to` trimmed and lower-cased (AC-3.2)" | — |
| 3.3 | "URL-decodes the :from segment (AC-3.3)" (`my%20tag`) | — |
| 3.4 | "answers 0 and changes nothing when … same tag once normalized" | "is a no-op when from and to normalize equal …": guards R1 |
| 4.1 | "rejects a missing body …": no `.send()` plus 6 bodies | — |
| 4.2 | "rejects an empty or whitespace-only `to`" | — |
| 4.3 | "modifies nothing on a 400 and validates before looking at :from": `work` and `ghost` × 9 bodies, then a snapshot | — |
| 4.4 | "answers 200 {changed:0} for a tag no note has, including an empty store" | — |
| 4.5 | "answers 0 and changes nothing when the same request is repeated" | — |

The plan's two extra contract rows are also tested: "rejects a non-JSON Content-Type body with 400" and
"rejects a JSON array body with 400".

## Findings

- **Spec fidelity (4/5).** 7e3b980 changed the pre-existing line `app.ts:62` from
  `app.delete("/notes/:id", (req, res)` to `app.delete("/notes/:id",(req, res)`. No task, AC or plan
  row asks for this, and decisions.md does not record it. It does not change behavior, which is why the
  score is 4 and not 3. It has one real cost: the line now falls inside the feature's changed-lines
  range, which pulled two DELETE-route mutants into the mutation gate (`mutation.json` `undetected`).
  Restoring the space would bring this dimension to 5. Everything else matches the plan:
  normalization stays in the store, validation runs before any store call, unknown and same tags answer
  200 with 0, and the endpoint was added to the README.
- **Test quality (4/5).** The measured evidence is strong. In `mutation.json`, all 38 mutants on the
  feature's own lines are detected (`notes.ts` 21/21, rename route 17/17). I checked both accepted
  entries against the code and the diff. `app.ts:62:14` StringLiteral (Survived) and `app.ts:62:41`
  BlockStatement (NoCoverage) are on the pre-existing DELETE route, which no AC of this spec names.
  "Changed only by whitespace" is true: the 7e3b980 hunk shows exactly that. Both reasons hold. The
  tests follow the plan's R5 rule: they compare with literals or a `structuredClone`, and use `toBe`
  only to prove an array was not reassigned. The edge cases still missing:
  - The plan's path-parameter contract says `:from` is "lower-cased. Not trimmed". No test pins this.
    The only spaced `:from` is `my%20tag` (an internal space). A change to `from.trim().toLowerCase()`
    would pass every test. Stryker does not generate an "add trim" mutant, so the 100% does not cover
    this case.
  - No test combines a case or whitespace normalized `to` with a merge (for example `to: " JOB "` on a
    note that already has `job`). Each half is pinned on its own (AC-3.2, AC-2.1).
  - AC-4.1 and AC-4.2 loop inside one `it`. The first failing case hides the rest, but the cases are
    labelled. This was a recorded decision.

  Adding the two tests above would raise this dimension to 5.
- **Code quality (4/5).** The code is idiomatic and minimal. The `f === t` guard carries a comment
  saying it is load-bearing (`notes.ts:54`). The doc comment states the precondition, and the route
  enforces it. The tags array is reassigned, not mutated, which is consistent with `archive`. The only
  nit is the `",(req"` spacing at `app.ts:62` (owasp-reviewer and QE also flagged it). The project has
  no formatter, so nothing catches it mechanically.
- **Trajectory (4/5).** The order is correct, both approval gates came before code, and a BLOCKED QE
  stopped the run instead of being scored around. Gaps that keep it from 5:
  1. The final QE PASS (ac92601) is not in a committed run trace yet. It is only in the `.events.jsonl`
     spool, and the trace will be written after this eval.
  2. owasp-reviewer ran static-only because Bash was denied to the background agent. The 3 lows are
     recorded in the trace, and this static-only review is the only security review on record.
  3. QE ran the mutation script under `mise exec -- bash …`, a wrapped variant of the authorized
     command. QE disclosed this itself, and the `bash -c` attempt was refused and not retried.
  4. The CI `service-mutation` job added in 46419af has not run in CI yet, so the 95% is local only.

  None of these is skipped or out-of-order verification.
- **Not scored, recorded for context.** 46419af (CI mutation job, `.gitignore` for the event spool) is
  adoption work outside this spec. It touches no source, test or contract of this feature.

## Recommended next step

- PASS: T3 can close once the run trace for the QE re-run and this eval is written. Then `/wellforge:done`
  can set `status: done`.
- Optional follow-ups (not blocking, no AC unmet):
  - Restore the space at `app.ts:62` (backend-dev, one-line `style:` commit).
  - Add API tests that pin "`:from` is not trimmed" and a normalized-`to` merge (backend-dev, via
    `/wellforge:implement`).
  - Add a test task for the untested `DELETE /notes/:id` route, as QE recommended. That is a separate
    bugfix or test spec, not this feature.
