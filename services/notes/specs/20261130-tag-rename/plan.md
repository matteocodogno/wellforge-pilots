---
spec: 20261130
status: approved
approved: 2026-11-30
approved_by: pilot operator (B-01)
---

# Plan: Rename a tag across all notes

## Architecture

**Components touched**: no new modules or dependencies. Verified against the code at `a8c25f4`:

| Component | File | Change |
|---|---|---|
| `NoteStore` (in-memory store, all domain logic) | `src/notes.ts` | add one method, `renameTag(from, to): number` |
| `createApp` (every route lives here) | `src/app.ts` | add one route, `POST /tags/:from/rename` |
| Store tests | `test/notes.test.ts` | new `describe("renameTag")` block |
| API tests | `test/app.test.ts` | new `describe("POST /tags/:from/rename")` block |
| Endpoint list | `README.md` | add `POST /tags/:from/rename` to the endpoints line |

`src/server.ts`, `Note` and the existing routes do not change. There is no `docs/adr/`, no
`groma/` map and no `.claude/context/glossary.md` in this project, so the plan cites no ADR and
no component ids. It follows the conventions in `AGENTS.md`.

**Interaction flow** (all of it synchronous, in a single event-loop turn):

```
POST /tags/:from/rename   body {"to": "..."}
  express.json()            (src/app.ts:6). No body or a non-JSON Content-Type leaves req.body undefined.
  router                    decodes :from with decodeURIComponent ("my%20tag" -> "my tag")
  route handler (app.ts)
    const { to } = req.body ?? {}
    typeof to !== "string" || to.trim() === ""  ->  400 {"error":"to is required"}; return
    const changed = store.renameTag(req.params.from, to)
    200 {"changed": changed}
  NoteStore.renameTag (notes.ts)
    f = from.toLowerCase()           // matched like the list filter at notes.ts:33. Not trimmed.
    t = to.trim().toLowerCase()      // stored trimmed and lower-cased (AC-3.2)
    if (f === t) return 0            // AC-3.4 guard. See Risks R1: it is load-bearing.
    for each note in this.notes.values()   // archived ones included (AC-1.2)
      skip unless note.tags.includes(f)
      note.tags = note.tags.includes(t)
        ? note.tags.filter((x) => x !== f)            // merge: t keeps its position (AC-2.1)
        : note.tags.map((x) => (x === f ? t : x))     // replace in place (AC-1.4)
      changed++
    return changed
```

**Why this shape**

- **Normalization lives in the store, validation in the route.** The code already splits the
  work this way. `create` lower-cases tags and trims the title (`notes.ts:17,19`), and `list`
  lower-cases the filter (`notes.ts:33`). Routes check types and emptiness and answer 400
  (`app.ts:28-31`). `renameTag` receives the raw `from` and `to` and normalizes them itself, so a
  direct store caller gets the same matching as the HTTP API.
- **Validation runs before the store is called.** This gives AC-4.3: an invalid `to` is a 400
  even when no note has `:from`, and a rejected request never reaches the store.
- **`note.tags` is reassigned only on notes that change, and never mutated in place.** A note
  without `f` keeps the very same array object. That makes "no other note is modified"
  (AC-1.3, AC-2.2, AC-3.4, AC-4.4) checkable with `toBe` in a unit test. Reassigning the
  property on the stored note object fits how `archive` already mutates stored notes
  (`notes.ts:40`).
- **The whole operation is atomic.** The handler is synchronous with no `await`, and nothing in
  the loop can throw: the tags are strings (see the invariant below), and only `includes`,
  `filter` and `map` are used. No other request can run partway through a rename, and a rename
  cannot stop halfway.
- **Invariant that the merge branch relies on.** Every stored tag is a lower-cased string and
  appears at most once per note. `create` builds tags with `new Set(tags.map(t => t.toLowerCase()))`.
  A non-string element throws there before the note is stored (a known defect, a non-goal in the
  spec), so it never reaches the store. `renameTag` keeps the invariant: the merge branch drops
  `f` instead of adding a second `t`.

**Alternatives rejected**

| Alternative | Why rejected |
|---|---|
| A separate `src/tags.ts` module or `TagService` | `AGENTS.md` puts all domain logic in `src/notes.ts`. `NoteStore.notes` is private, so a separate module would either reach into it or use `list({ includeArchived: true })` and mutate the objects it returns. That second option relies on `list` handing back live references, which is the leaked-internals smell. |
| Do the rename in the route over `store.list({ includeArchived: true })` | Puts domain logic in the route and couples it to reference semantics. It cannot be unit-tested apart from HTTP. |
| Normalize in the route and give the store pre-normalized values | Breaks the store-normalizes convention (`create`, `list`). A direct store caller could then bypass the lower-casing. |
| Return the changed notes or their ids from `renameTag` | The spec's non-goals say the response is the count only. Returning more is speculative. |
| A store-side guard against an empty normalized `to` (throw or no-op) | The route already rejects it (AC-4.2). `create` has no such guard for an empty title either (the route checks it). The guard would add a branch that no AC reaches. The precondition is written in the method's doc comment instead. |
| A shared `normalizeTag()` helper | The three normalizations really differ: create lower-cases, `:from` lower-cases, and `to` trims and lower-cases (all decided in the spec). One helper would suggest they are the same rule. |
| Error middleware for malformed JSON and bad percent-encoding | The approved spec keeps these framework-answered and out of scope. |

## Data model

**No schema change.** The `Note` interface (`src/notes.ts:1-8`) stays as it is. Storage is the
in-memory `Map<number, Note>` (`notes.ts:11`), so there is no migration and no data-at-rest
format. The only state change is that `Note.tags` is reassigned to a new array on each note
that carries the normalized `from` tag.

Store contract sketch (`src/notes.ts`, inside `NoteStore`):

```ts
/**
 * Renames tag `from` to `to` on every note, archived ones included.
 * `from` is lower-cased (not trimmed). `to` is trimmed and lower-cased.
 * When a note already has `to`, `from` is removed and `to` keeps its position (merge).
 * Precondition: `to.trim()` is non-empty (the route rejects anything else with a 400).
 * Returns the number of notes whose tags changed. It is 0 when `from` and `to` normalize equal.
 */
renameTag(from: string, to: string): number
```

## API contracts

### `POST /tags/{from}/rename`

**Path parameter**

| Name | Type | Handling |
|---|---|---|
| `from` | string, one non-empty path segment | URL-decoded by the router (`%20` becomes a space, `%2F` becomes `/`), then lower-cased. Not trimmed and never rejected by the route. |

**Request body**: `Content-Type: application/json`

```json
{ "to": "string" }
```

| Field | Type | Rule |
|---|---|---|
| `to` | string | required. After `trim()` it is non-empty. Stored as `to.trim().toLowerCase()`. No length or character limits. |
| any other field | any | ignored |

**Responses** (route code)

| Case | Status | Body (exact) |
|---|---|---|
| Success, including an unknown `from` (AC-4.4), `from` equal to `to` after normalization (AC-3.4), and a repeated request (AC-4.5) | `200` | `{ "changed": <integer >= 0> }` |
| No body. A non-JSON Content-Type (body unparsed). A JSON body without `to`. `to` not a string (`5`, `null`, `true`, `[...]`, `{...}`). A JSON array body. | `400` | `{ "error": "to is required" }` |
| `to` is `""` or whitespace only | `400` | `{ "error": "to is required" }` |

`changed` counts the notes whose `tags` array changed. A note counts at most once.

```ts
// response types, for reference (not exported types)
type RenameOk = { changed: number };
type RenameBad = { error: "to is required" };
```

**Framework-answered (not part of this contract, unspecified per the spec, and not to be
asserted by tests).** Each row except the last was observed on express 5.3.0 / body-parser 2.4.0 / router 2.3.0 /
path-to-regexp 8.4.2 with a throwaway in-memory probe:

| Input | Observed answer |
|---|---|
| Malformed JSON (`{"to":`) | `400 text/html` (finalhandler, stack trace unless `NODE_ENV=production`) |
| A bare JSON primitive body (`null`, `5`) under `strict` | `400 text/html` |
| Malformed percent-encoding in `:from` (`%E0%A4%A`) | `400 text/html` |
| Empty `:from` (`/tags//rename`) | `404 text/html` |
| Body over 100kb | `413` expected from body-parser's default `limit` (not probed) |

Routing is case-insensitive and non-strict, so `/TAGS/work/RENAME` and `/tags/work/rename/`
also reach the handler. This is harmless and stays unspecified.

## Test strategy

Two levels, both in-process, with no server started (`AGENTS.md` convention):

- **unit**: `test/notes.test.ts`, a fresh `new NoteStore()` per test. Covers merge, order and
  reference semantics.
- **integration (API)**: `test/app.test.ts`, a fresh `createApp()` per test, through supertest.
  Each AC is stated in HTTP terms, so each AC has at least one API test here, which is the proof
  of record. Notes are seeded with `POST /notes` and archived with `POST /notes/:id/archive`.
  State is read back with `GET /notes/:id` or with `GET /notes?archived=true` (every note,
  archived ones included, in insertion order). Call that snapshot `all()`.

No e2e level: there is no frontend and no deployment.

**Rules for the test author**

1. Response bodies are asserted with `toEqual(...)` against the exact literal from the spec
   (`{ changed: 2 }`, `{ error: "to is required" }`) and also `status`.
2. To prove "not modified", take `before = await all()` and later compare `toEqual(after)`. HTTP
   bodies are copies already. In unit tests, use `structuredClone` on the notes before the call,
   or compare with literals. **Never compare a held store reference with itself**: that always
   passes (see Risk R5).
3. The no-body case uses `request(app).post(url)` with **no** `.send()` at all. This is the path
   that leaves `req.body` undefined.
4. Do not assert the framework-answered cases listed above.
5. Write each test first and watch it fail before the code exists (TDD).

### AC to test mapping

| AC | Level | Test (file, what it does) | What proves it |
|---|---|---|---|
| AC-1.1 | integration (+ unit) | app: seed notes 1 `["work","a"]`, 2 `["work"]`, 3 `["b"]`. `POST /tags/work/rename {"to":"job"}`. Unit: same setup on `NoteStore`. | `200`, body `toEqual({changed:2})`. `GET /notes/1,2,3` tags `["job","a"]`, `["job"]`, `["b"]`. Unit: returns `2`, same tags. |
| AC-1.2 | integration (+ unit) | app: seed two notes `["work"]`, archive one, then rename to `job`. | body `{changed:2}`. Both have tags `["job"]` (`GET /notes/:id`). The archived one has `archived: true`, the other `false`. |
| AC-1.3 | integration + unit | app: seed a note with `work` plus notes without it. `before = all()`, rename, `after = all()`. Unit: hold the untouched notes' `tags` array references and clone the touched note first. | API: for the renamed note, `id`, `title`, `body`, `createdAt` and `archived` equal `before`. Every note without `work` deep-equals its `before` entry. Unit: an untouched note's `tags` is `toBe` the same array (never reassigned). The touched note's other fields equal the clone. |
| AC-1.4 | integration + unit | a note `["x","work","y"]` without `job`, rename `work` to `job`. | tags `toEqual(["x","job","y"])` (order asserted). |
| AC-1.5 | integration | seed an archived and an unarchived note with `work`, rename to `job`, then `GET /notes?tag=work&archived=true` and `GET /notes?tag=job&archived=true`. | first: `200`, body `[]`. second: ids `toEqual` both ids, the archived one included. |
| AC-2.1 | integration + unit | a note `["a","work","job"]`, rename `work` to `job`. | tags `toEqual(["a","job"])`. Body `{changed:1}` (counted once). |
| AC-2.2 | integration + unit | note A `["job"]`, note B `["work"]`, rename `work` to `job`. A second case: only A exists. | first: `{changed:1}`, A unchanged (`toEqual` before; unit: A's `tags` `toBe` the original array). second: `{changed:0}`. |
| AC-3.1 | integration | a note `work`, `POST /tags/WORK/rename {"to":"job"}`. | `200`, `{changed:1}`, tags `["job"]`. |
| AC-3.2 | integration | a note `work`, `POST /tags/work/rename {"to":"  Job "}`. | tags `toEqual(["job"])`. |
| AC-3.3 | integration | a note with tag `my tag`, `POST /tags/my%20tag/rename {"to":"job"}`. | `200`, `{changed:1}`, tags `["job"]`. |
| AC-3.4 | integration + unit | a note `work`, `POST /tags/Work/rename {"to":" WORK "}`. Unit: `renameTag("Work", " WORK ")`. | `200`, `{changed:0}`, `all()` `toEqual(before)`. Unit: returns `0`, the note's `tags` is `toBe` the original and still equals `["work"]`. **This is the regression guard for R1.** |
| AC-4.1 | integration | `it.each` over: no body (no `.send()`), `{}`, `{to:5}`, `{to:null}`, `{to:true}`, `{to:["job"]}`, `{to:{}}`. | each case: `400`, body `toEqual({error:"to is required"})`. |
| AC-4.2 | integration | `it.each` over `{to:""}`, `{to:"   "}`. | each case: `400`, `{error:"to is required"}`. |
| AC-4.3 | integration | seed notes with `work`, `before = all()`. Send every invalid body from AC-4.1 and AC-4.2 to `/tags/work/rename`. Then `POST /tags/ghost/rename` with `{to:""}` and with no body. | every response is `400` with `{error:"to is required"}`. `all()` `toEqual(before)`. The ghost requests answer `400`, not `200 {changed:0}`. |
| AC-4.4 | integration | (a) a fresh app with no notes: `POST /tags/ghost/rename {"to":"job"}`. (b) seeded notes without `ghost`, `before = all()`, the same request. | both: `200`, `{changed:0}`. In (b), `all()` `toEqual(before)`. |
| AC-4.5 | integration | seed notes with `work`, rename to `job`, `mid = all()`, send the identical request again. | the second answer is `200`, `{changed:0}`. `all()` `toEqual(mid)`. |

**Contract rows beyond the ACs.** The 400 contract also covers two inputs that no AC names.
Each gets one API test, so that the contract and the tests agree:

| Contract row | Test | What proves it |
|---|---|---|
| A non-JSON Content-Type (`.set("Content-Type","text/plain").send("to=job")`) | app | `400`, `{error:"to is required"}` |
| A JSON array body (`.send(["job"])`) | app | `400`, `{error:"to is required"}` |

**Totality check**: 16 of 16 ACs mapped (US-1: 5, US-2: 2, US-3: 4, US-4: 5). No AC is unmappable.

**Branch coverage of the new code**: `req.body ?? {}` both sides (AC-4.1 no-body and `{}`).
The `typeof` and `trim` arms (AC-4.1, AC-4.2, success). The `f === t` guard (AC-3.4). The skip
of notes without `f` (AC-1.1 note 3). Merge versus replace (AC-2.1, AC-1.4). Every new line and
branch is covered, so the total lines and branches percentages can only rise from today's
measured 66.31% / 73.91% (`vitest run --coverage`, 2026-11-30). The CI floor is a 66 lines
baseline, with a central target of 80/70.

**Verification commands** (from `services/notes`, through mise):
`mise exec -- pnpm test`, `mise exec -- pnpm lint`, `mise exec -- pnpm typecheck`,
`mise exec -- pnpm exec vitest run --coverage`.

## Risks

| # | Risk | Mitigation / early check |
|---|---|---|
| R1 | **When `from` and `to` normalize to the same value, the merge branch deletes the tag.** Without the `f === t` guard, a note with `work` renamed to `" WORK "` would take the merge branch (it "already has" `t`) and lose `work`, and the answer would be `{changed:1}`. A throwaway run of the algorithm confirmed this. | Keep the early `return 0`. The AC-3.4 tests (API and unit) are written first and fail without the guard. |
| R2 | **`req.body` is `undefined` when there is no body or a non-JSON type** (Express 5 and body-parser 2 behavior, confirmed by probe). Destructuring it directly throws, and the client gets a `500` HTML page. | Use `req.body ?? {}`, as `POST /notes` does (`app.ts:27`). The AC-4.1 no-body case sends no `.send()` at all. |
| R3 | **Validation placed after the store call** would modify notes and then answer 400, or answer `{changed:0}` for a ghost tag with an invalid `to`. | The handler validates and `return`s before `store.renameTag`. The AC-4.3 tests cover both halves. |
| R4 | **Trim asymmetry** (decided in the spec): `to` is trimmed, but neither `:from` nor tags stored by `create` are. A tag `" work"` that `create` stored can only be addressed as `/tags/%20work/rename`. | Accepted at approval. Recorded in the API contract so clients know. |
| R5 | **False-green unit tests through shared references**: `get` and `list` return live note objects (`notes.ts:27-35`). A test that compares a held note with itself after the rename always passes. | Test rule 2: clone before, or compare with literals. Use `toBe` on the `tags` array only to prove it was *not* reassigned. |
| R6 | **Coverage gate mechanics unverified**: the reusable `quality-node.yml@gates-v21` body is external and was not read. `pnpm test` has no `--coverage` flag. | All new code is fully covered, so the ratio can only rise. Run `vitest run --coverage` locally before opening the PR. Optionally raise `coverage-lines-baseline` to the newly measured floor in `.github/workflows/quality-notes.yml` (the ratchet rule allows only raising it). That is a separate file at the repo root, so the tasks step decides whether to include it. |
| R7 | **Unicode case mapping**: `toLowerCase()` is locale-independent but not full case folding (for example `"İ"` becomes `"i̇"`). | Consistent with `create` and `list`, which is the spec's requirement ("as everywhere else"). No change. |
| R8 | **Cost per request is O(notes × tags)**, and the only bound on `to` is the 100kb body limit. | The store is in-memory and small. `create` has the same lack of limits, and limits are a spec non-goal. One `to` string is shared across all notes, so memory does not grow with the number of notes. |

## Security

**Security-sensitive: YES (conservative).** None of the listed triggers applies strictly. There
is no auth to touch (the service has none), no upload, no outbound call, no payment, and no
regulated data. I flag it anyway for three reasons:

1. **This is the first bulk-mutation endpoint on an unauthenticated API.** Until now one request
   could change at most one note. With this route, one anonymous request can rewrite the tags of
   every note. The lack of auth is a spec non-goal: record it as an accepted risk, not a defect of
   this feature.
2. **Untrusted input drives the matching.** `:from` is a URL-decoded path segment and `to` is a
   JSON value. Both are user free text, and both end up stored in notes, which may hold personal
   data.
3. **Error leakage**: the framework-answered 400s (malformed JSON, bad percent-encoding) render
   HTML with a stack trace unless `NODE_ENV=production`. This exists today for every route and the
   spec puts it out of scope, but the reviewer should record it.

**Surfaces for the `owasp-reviewer` pass** (in parallel with QE, standard tier; no frontier
escalation, because there is no regulated or high-risk data):

- `POST /tags/:from/rename` in `src/app.ts`: type confusion on `to` (only `typeof === "string"`
  passes), `req.body ?? {}`, and validation before any state change.
- `NoteStore.renameTag` in `src/notes.ts`: **exact string equality only**. No `RegExp` built from
  `from` or `to` (ReDoS and pattern injection), and no object or record keyed by tag name.
  `/tags/__proto__/rename` reaches the handler with `from === "__proto__"` (probe-confirmed), and
  a body `{"__proto__":{"to":"x"}}` parses to an own property, so `to` is `undefined` and the
  answer is 400. Arrays and `includes`/`filter`/`map` are prototype-safe.
- Abuse and DoS: the O(notes) work per request and the 100kb body limit (R8).

## ADR candidates

None. Every choice that constrains future work was made in the approved spec and recorded there
with its rejected alternative:

- the response shape `{changed}`
- unknown tag answers 200, not 404
- `from` equal to `to` answers 200 with 0, not 400
- trimming `to`
- tag order

The action-route style `POST /<collection>/:key/<verb>` already exists (`POST /notes/:id/archive`).
Keeping the logic in `NoteStore` follows `AGENTS.md`. Nothing in this plan picks a library, a
pattern or a contract-versioning rule.
