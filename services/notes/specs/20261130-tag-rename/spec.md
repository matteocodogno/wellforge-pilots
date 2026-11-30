---
id: 20261130
slug: tag-rename
status: done
done: 2026-11-30
rigor: production
created: 2026-11-30
approved: 2026-11-30
approved_by: pilot operator (B-01; the owner delegated the pilot features' gates)
---

# Rename a tag across all notes

## Problem
A note's tags can only be set when the note is created (`POST /notes`, `src/app.ts:26-33`);
no route changes them afterwards, and the store has no operation that touches tags on
existing notes (`src/notes.ts:10-51`). Someone who wants to correct a misspelled tag, or fold
two tags into one, has to delete and recreate every note that carries it, losing its `id` and
`createdAt`. Notes are listed by tag (`GET /notes?tag=`, `src/app.ts:12-15`), so a tag that
is spelled two ways splits one topic into two lists.

## User stories
### US-1: Rename a tag on every note that has it
As a notes user, I want to rename a tag everywhere in one request, so that one topic is
reachable under one tag without editing each note.

**Acceptance criteria:**
- AC-1.1: Given note 1 with tags `["work","a"]`, note 2 with tags `["work"]` and note 3 with tags `["b"]`, when `POST /tags/work/rename` is sent with body `{"to":"job"}`, then the response is 200 with body exactly `{"changed":2}`, and notes 1, 2 and 3 afterwards have tags `["job","a"]`, `["job"]` and `["b"]`.
- AC-1.2: Given an archived note with tags `["work"]` and an unarchived note with tags `["work"]`, when `POST /tags/work/rename` is sent with `{"to":"job"}`, then the response body is `{"changed":2}`, both notes have tags `["job"]`, and the archived note is still archived.
- AC-1.3: Given a note with tag `work`, when the rename is applied, then that note's `id`, `title`, `body`, `createdAt` and `archived` are identical to their values before the request, and no note that lacks the tag `work` is modified.
- AC-1.4: Given a note with tags `["x","work","y"]` that does not have `job`, when `work` is renamed to `job`, then its tags are `["x","job","y"]` (the new tag takes the old tag's position).
- AC-1.5: Given notes (archived and not) that had `work` before a successful rename to `job`, when `GET /notes?tag=work&archived=true` is called, then the response is 200 with `[]`, and `GET /notes?tag=job&archived=true` returns every one of those notes.

### US-2: Merge into a tag a note already has
As a notes user, I want renaming into an existing tag to merge cleanly, so that renaming never
leaves a note with the same tag twice.

**Acceptance criteria:**
- AC-2.1: Given a note with tags `["a","work","job"]`, when `work` is renamed to `job`, then its tags are `["a","job"]` (no duplicate; `job` keeps its existing position, `work` is removed), and that note is counted once in `changed`.
- AC-2.2: Given a note with tags `["job"]` and no `work`, when `work` is renamed to `job`, then that note is unchanged and is not counted in `changed`.

### US-3: Tags stay normalized as everywhere else
As a notes user, I want tag names matched and stored the way the rest of the API does it, so
that casing and stray spaces never create look-alike tags.

**Acceptance criteria:**
- AC-3.1: Given a note with tag `work`, when `POST /tags/WORK/rename` is sent with `{"to":"job"}`, then the response is `200 {"changed":1}` (`:from` is matched after lower-casing, as the list filter does at `src/notes.ts:33`).
- AC-3.2: Given a note with tag `work`, when `POST /tags/work/rename` is sent with `{"to":"  Job "}`, then the note's tags are `["job"]` (`to` is trimmed and lower-cased before it is stored).
- AC-3.3: Given a note with tag `my tag`, when `POST /tags/my%20tag/rename` is sent with `{"to":"job"}`, then the response is `200 {"changed":1}` (the path segment is URL-decoded before matching).
- AC-3.4: Given a note with tag `work`, when `POST /tags/Work/rename` is sent with `{"to":" WORK "}` (same tag once normalized), then the response is `200 {"changed":0}` and no note is modified.

### US-4: Bad requests and no-op renames are predictable
As an API client, I want invalid input rejected with the service's usual error shape and
harmless renames answered consistently, so that I can retry safely and tell mistakes from no-ops.

**Acceptance criteria:**
- AC-4.1: Given any state, when `POST /tags/work/rename` is sent with no body, with `{}`, or with `to` that is not a string (`5`, `null`, `true`, `["job"]`, `{}`), then the response is 400 with body exactly `{"error":"to is required"}`.
- AC-4.2: Given any state, when `POST /tags/work/rename` is sent with `to` equal to `""` or to whitespace only (e.g. `"   "`), then the response is 400 with body exactly `{"error":"to is required"}`.
- AC-4.3: Given notes with tag `work`, when a request is rejected with 400 (AC-4.1, AC-4.2), then no note is modified; and given a `:from` that no note has, an invalid `to` still yields 400, not the AC-4.4 answer.
- AC-4.4: Given no note has the tag `ghost` (including when the store holds no notes), when `POST /tags/ghost/rename` is sent with `{"to":"job"}`, then the response is `200 {"changed":0}` and no note is modified.
- AC-4.5: Given a successful rename of `work` to `job`, when the identical request is sent again, then the response is `200 {"changed":0}` and no note is modified.

## Non-goals
- Listing tags, or counting notes per tag: not requested; the only output is the number of notes changed.
- Returning the changed notes or their ids: the response carries the count only.
- Renaming tags on a subset of notes (a single note, or only unarchived notes): the request is global by definition.
- Adding, removing or editing the tags of one note: no per-note tag route is part of this feature.
- Validation of tags on `POST /notes`: today a non-string element in `tags` is passed straight to `toLowerCase()` (`src/app.ts:32`, `src/notes.ts:19`) and throws; that is an existing defect, to be fixed as its own bugfix with its own failing test.
- Trimming or validating existing stored tags, or the `:from` segment: `:from` is only lower-cased and matched, never rejected.
- Length limits or character restrictions on `to`: create has none either.
- Authentication, persistence across restarts, undo: the service has none (in-memory store, no auth).
- Changing how malformed JSON bodies are answered (see open questions).

## Open questions
- [x] Response body shape: the goal says "answers with the number of notes changed" without a shape. The spec uses `{"changed": <integer>}` with status 200. Recommendation: keep it (an object leaves room to add fields; a bare number is awkward JSON). — accepted at approval: the recommendation
- [x] Unknown tag (no note has `:from`): AC-4.4 answers `200 {"changed":0}`; the alternative is `404 {"error":"not found"}` (the existing missing-note convention, `src/app.ts:38`). Recommendation: 200 with 0, because tags are not resources of their own and it keeps a retried request idempotent (AC-4.5); a 404 would also report a typo in `:from`. — accepted at approval: the recommendation
- [x] `:from` equal to `to` after normalization (AC-3.4): spec answers `200 {"changed":0}`; alternative is `400`. Recommendation: 200 with 0, since nothing needs to change and "notes changed" is literally 0. — accepted at approval: the recommendation
- [x] Trimming `to` (AC-3.2): create does not trim tags today (`src/notes.ts:19`), so a stored tag may carry spaces. Recommendation: trim `to` anyway, because a tag with surrounding spaces is almost always a typo, and it lets a rename also clean up a stray-space tag (`:from` is not trimmed, so `/tags/%20x/rename` with `{"to":"x"}` can match it). Alternative: store `to` lower-cased but untrimmed, exactly as create does. — accepted at approval: the recommendation
- [x] Tag order (AC-1.4, AC-2.1): the spec fixes where the new tag lands. Recommendation: in-place replacement when `to` is absent, the existing `to` position kept on a merge. Alternative: leave order unspecified (callers should not rely on it). Only the order inside `tags` is affected. — accepted at approval: the recommendation
- [x] Malformed JSON body (`{"to":`): the answer comes from the framework's default handling (`express.json()`, `src/app.ts:6`; there is no error middleware), not from route code, and I did not verify its exact status or body shape. Recommendation: leave as is, as for every other route; do not promise `{ "error": ... }` for it here. — accepted at approval: the recommendation
- [x] An empty `:from` (`POST /tags//rename`) does not reach the route; the framework answers. Recommendation: leave unspecified, same as above. — accepted at approval: the recommendation
