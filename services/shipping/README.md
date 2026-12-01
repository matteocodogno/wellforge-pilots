# Shipping

A WellForge full-stack service.

A **Go** service on the standard library's `net/http`, PostgreSQL through **pgx** + **sqlc**, migrations by **goose**, OpenAPI at `/openapi.json`.

## Quickstart

```bash
mise install        # install the pinned toolchain (Go, golangci-lint, sqlc)
mise run install    # download dependencies (go.sum is committed)
mise run dev        # run the service on http://localhost:3000 (starts PostgreSQL first)
curl localhost:3000/health
```

## Layout

| Path | What |
|---|---|
| `internal/httpapi/` | `New(deps)` — every route (`routes()`), `/openapi.json`, request logging, panic recovery |
| `cmd/server/` | process wiring: config, logger, pool + migrations, listener, graceful shutdown |
| `internal/config/` | configuration from the environment |
| `queries/` → `internal/db/` | SQL, and the typed Go sqlc generates from it (`mise run db:generate`) |
| `migrations/` | goose migrations, embedded and applied at startup |
| `specs/` | Spec-driven workflow artifacts (see `specs/README.md`) |
| `mise.toml` | Tool pins + every task |
| `.forge/manifest.json` | WellForge generation manifest (upgrade contract) |

## Commands

| Command | What it does |
|---|---|
| `mise run dev` | Run the service |
| `mise run test` | Unit + HTTP tests, race detector on (no Docker) |
| `mise run test:integration` | Tests against a throwaway Postgres (Docker) |
| `mise run lint` | gofmt/goimports + golangci-lint + sqlc output up to date |
| `mise run coverage` | Statement coverage, as CI measures it |
| `mise run audit` | Vulnerabilities the code can reach (govulncheck) |
| `mise run build` | Build `bin/server` |


## Your database is per-checkout

Two git worktrees of this repo do **not** share a database. The name, the published port and
the compose project are derived from the checkout's own path, so a second worktree cannot
drop or migrate the database the first one is testing against:

```bash
mise run wt:info      # what THIS checkout resolved: database, port, compose project
```

| | primary checkout | a linked worktree |
|---|---|---|
| database | `shipping` | `shipping_wt<hash>` |
| host port | `5432` | `5432 + (hash mod 1000)` |
| compose project | `shipping` | `shipping_wt<hash>` |

Your main checkout keeps the plain name and port 5432, so nothing you already have changes.

- `mise run db:guard` refuses to act on a database that is not this checkout's, and runs
  automatically before `dev`, `test` and every migration task. If it refuses, something is
  pointing this checkout at another one's database — that is a real finding.
- **Integration tests never touch it.** `mise run test:integration` starts a
  throwaway PostgreSQL (Testcontainers, needs Docker); the default `mise run test` needs no
  Docker at all.
- **If port 5432 is already taken on your machine**, put
  `WF_DB_BASE_PORT=7432` (any free base) in `.wellforge/local.env`. The file is gitignored
  and machine-local, which is why this is not a project setting. `WF_DB_NAME=<name>` there
  deliberately shares a database. Not in `.mise.local.toml`: mise reads it too late for
  `DATABASE_URL`.
- Run `mise trust` once in each new worktree. An untrusted config resolves these values to
  nothing, which silently puts every checkout back on one database.


## Documentation

See [AGENTS.md](./AGENTS.md) for the full stack reference, conventions, and the
spec-driven development workflow.
