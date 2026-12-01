# Inventory

A WellForge full-stack service.

A **Python** service: **Django** + **Django Ninja**, PostgreSQL through the Django ORM, OpenAPI at `/openapi.json` (docs at `/docs`).

## Quickstart

```bash
mise install        # install the pinned tools (uv)
mise run install    # uv sync — Python 3.14 + dependencies; writes uv.lock, commit it
mise run dev        # development server on http://localhost:8000 (starts PostgreSQL, applies migrations)
curl localhost:8000/health
```

## Layout

| Path | What |
|---|---|
| `config/settings.py` | settings from the environment — a missing required variable fails at startup |
| `config/api.py` | the NinjaAPI: every router, the error shape, `/openapi.json`, `/docs` |
| `core/` | the first app: the health route and the error types |
| `tests/` | pytest through Django's test client; `tests/integration/` against a real Postgres (marker `integration`) |
| `specs/` | Spec-driven workflow artifacts (see `specs/README.md`) |
| `mise.toml` | Tool pins + every task |
| `.forge/manifest.json` | WellForge generation manifest (upgrade contract) |

## Commands

| Command | What it does |
|---|---|
| `mise run dev` | Run the development server |
| `mise run test` | Unit + HTTP tests (no Docker) |
| `mise run test:integration` | Tests against a throwaway Postgres (Docker) |
| `mise run db:makemigrations` / `db:migrate` | Generate / apply migrations |
| `mise run lint` | ruff + mypy (strict) |
| `mise run coverage` | Line coverage, as CI measures it |
| `mise run audit` | pip-audit on the production dependencies |
| `mise run build` | `manage.py check` |


## Your database is per-checkout

Two git worktrees of this repo do **not** share a database. The name, the published port and
the compose project are derived from the checkout's own path, so a second worktree cannot
drop or migrate the database the first one is testing against:

```bash
mise run wt:info      # what THIS checkout resolved: database, port, compose project
```

| | primary checkout | a linked worktree |
|---|---|---|
| database | `inventory` | `inventory_wt<hash>` |
| host port | `5432` | `5432 + (hash mod 1000)` |
| compose project | `inventory` | `inventory_wt<hash>` |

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
