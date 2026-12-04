# wellforge-pilots

A pilot of [WellForge](https://github.com/matteocodogno/wellforge): one project per preset,
generated into subdirectories of this one repository, plus one hand-written project that was
**adopted** rather than generated. Every project runs its own quality gates in this
repository's GitHub Actions (`.github/workflows/quality-<slug>.yml`), releases with its own
`<slug>-v<version>` tags, and keeps its own specs.

| Path | Preset | What it is |
|---|---|---|
| `services/catalog` | `spring-kotlin-react` | Spring Boot + Kotlin backend, React frontend |
| `services/storefront` | `hono-react` | Hono + TypeScript backend, React frontend |
| `services/pricing` | `rust-axum` | Rust service (Axum) |
| `services/inventory` | `python-django` | Python service (Django Ninja) |
| `services/shipping` | `go-service` | Go service (net/http) |
| `infra/platform` | `pulumi-gcp-ts` | Pulumi infrastructure on GCP |
| `services/notes` | adopted | a small Node/TypeScript API written by hand, then `/wellforge:adopt` |

Work on one project at a time: open Claude Code in its directory.

WF-003 negative case 5 (commit-lint). Throwaway; never merged.
