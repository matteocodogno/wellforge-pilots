# notes — agent context

A small notes API: create, list (by tag, archived or not), search, archive and delete notes.
In-memory storage; no database, no frontend. One project of several in the
`wellforge-pilots` repository — it lives in `services/notes/`, and every command below runs
from here.

## Stack (as installed)

- Node.js (not pinned by the project; developed on 22) · TypeScript 5.9 (`strict`, ESM,
  `module`/`moduleResolution: NodeNext`)
- Express 5.3
- Vitest 3.2 + supertest for tests · ESLint 9 with `typescript-eslint` (recommended configs)
- pnpm 10.4.1 (`packageManager` in `package.json`) · `tsx` for the dev server

## Commands

| What | Command |
|---|---|
| install | `pnpm install` |
| dev server (watch, port 3000 or `$PORT`) | `pnpm dev` |
| build (`tsc` → `dist/`) | `pnpm build` |
| run the build | `pnpm start` |
| tests | `pnpm test` |
| lint | `pnpm lint` |

## Layout

- `src/notes.ts` — the `Note` type and `NoteStore`, the in-memory store (all domain logic).
- `src/app.ts` — `createApp(store?)` builds the Express app; every route is defined here.
- `src/server.ts` — entry point: `createApp().listen(port)`.
- `test/*.test.ts` — Vitest tests: `NoteStore` directly, the API through supertest.

## Conventions (observed)

- **The app is built by a factory**, `createApp(store = new NoteStore())`, so tests get a fresh
  app and store each time and never start a server — keep it that way for new routes.
- **Imports carry the `.js` extension** (`./notes.js`), as NodeNext resolution requires.
- **Validation is inline in the route**: a bad request answers `400 { "error": "<what is
  wrong>" }`, a missing note `404 { "error": "not found" }`, and the handler `return`s right
  after sending. There is no validation library and no central error middleware.
- Tags are stored lower-cased and de-duplicated; titles trimmed.
- Tests: `describe`/`it` with `expect`, one file per module, under `test/`.

## Workflow

This project uses the WellForge spec-driven workflow: features are specified in `specs/`
(`/wellforge:spec` → `/wellforge:plan` → `/wellforge:tasks` → `/wellforge:implement`, or
`/wellforge:orchestrate` end to end). Commits follow Conventional Commits, and history is
linear (rebase, never merge). Releases follow `RELEASING.md`.
