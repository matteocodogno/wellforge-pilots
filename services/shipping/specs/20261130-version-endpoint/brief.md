---
id: 20261130
slug: version-endpoint
rigor: spike
status: done
created: 2026-11-30
done: 2026-11-30
---

# Add a GET /version endpoint that returns the service name and its version as JSON, with a test

## Question
Can the service expose its name and build version over HTTP cheaply, within the existing
routes()/openapi.json contract? (Pilot run measuring spike-tier cost.)

## Build
- `internal/httpapi/version.go`: `ServiceName` const, `Version` var (default `dev`, set via `-ldflags -X`), handler returning `{"name","version"}`.
- One `GET /version` entry in `routes()`.
- `/version` path + `VersionInfo` schema in `openapi.json`.
- `TestVersionReportsServiceNameAndVersion` in `api_test.go`.

## Out of scope
- Injecting the real version at build time (`mise run build`, Dockerfile, release) — marked `// SPIKE:`.
- Git commit/build date fields; version from `runtime/debug.ReadBuildInfo`.

## Findings
- Works: `GET /version` → 200 `{"name":"shipping","version":"dev"}`; OpenAPI drift test passes with the new path.
- Gates (advisory): test pass, build pass, lint 0 issues, coverage 95.3% total (httpapi 95.9%).
- Security floor: govulncheck no vulnerabilities; diff secret-pattern scan clean (gitleaks not installed).
- To promote: wire `-ldflags "-X shipping/internal/httpapi.Version=..."` into build/release so the value is real.
