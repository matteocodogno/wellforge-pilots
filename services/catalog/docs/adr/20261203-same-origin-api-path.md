# 20261203 — Browser reaches the API same-origin under `/api`

**Date:** 2026-12-03  
**Status:** Accepted  
**Deciders:** Maintainer (approved `specs/20261203-product-name-prefix-search/plan.md` on 2026-12-03)  
**Project:** catalog (WellForge pilot wf003)

---

## Context

The first browser feature to call the backend is product search, and the backend is a new, public, unauthenticated endpoint. The frontend has so far had no API calls, and `VITE_API_BASE_URL` pointed at an absolute `http://localhost:8080`. A cross-origin setup would require the backend to allow the frontend's origin, which means a second configuration surface (allowed origins per environment) and a cross-origin attack surface that this feature does not need. No deployment topology for the bundle is defined in this repository.

## Decision

We will have the browser call the API on the same origin under `/api`. The Vite dev server and `vite preview` proxy `/api` to the backend, `VITE_API_BASE_URL` defaults to `/`, and the backend adds no CORS configuration. Whatever serves the production bundle must route `/api` to the backend; that deployment is outside this decision and must be confirmed before a deployment exists.

## Failure shape

**What class of mistake does this prevent?** A piece of the request path that exists only in one environment is quietly assumed to exist in another. The dev proxy, a preview server, a same-host deployment, or an allow-list entry makes the local setup work, so the code looks correct everywhere it has been run. Then the bundle is served from a place where nothing provides that piece, and the failure appears only after release, as an unreachable or rejected request.

The symmetric cases are the ones that get missed:
- **Client assumes the server, and server assumes the client:** the browser assumes `/api` is reachable from its origin, and the server assumes a set of origins that may call it. Both halves of one trust boundary must be checked together.
- **Dev vs deployed:** a proxy block, a fallback default, or an environment variable that changes meaning between development, preview and production.
- **Outbound vs inbound:** a value that the frontend builds into a URL (the base) and the routing that the server side or the edge must honour for it. A change on one side is not visible on the other.
- **Add vs remove:** a header or an allow-list added to make a local request succeed is the same shape as a proxy that only exists locally. Either one can be removed or forgotten in a later environment.

Recognise it by: an environment variable whose default differs between environments; a proxy or rewrite present in one dev or preview config and absent from deployment; an added `Access-Control-Allow-Origin` or equivalent; a hard-coded host in a fetch; and a feature whose only verified path runs under the dev server.

## Options considered

### Option A — same-origin `/api`, proxied in dev and preview (chosen)
`VITE_API_BASE_URL = "/"`; `vite.config.ts` proxies `/api` to `API_PROXY_TARGET` (non-`VITE_`, read only in Node, never inlined into the bundle). The URL builder strips the trailing slash from the base and encodes all query values.

**Pros:**
- No cross-origin requests, so no CORS headers and no per-environment origin list.
- The only proxy target lives in build-time configuration that is never shipped to the browser.
- The URL builder still accepts an absolute base if one is ever set.

**Cons:**
- The production path depends on routing outside this repository. If the bundle is served without `/api` routed to the backend, every search fails.
- The proxy wiring is verified by a manual smoke check, not by an automated browser test (no E2E runner exists).

### Option B — backend CORS allow-list (rejected)
`WebMvcConfigurer.addCorsMappings` with an allowed-origins property, and an absolute `VITE_API_BASE_URL`.

**Pros:**
- Works without a proxy in any environment that the allow-list names.
- The frontend can run from a different host.

**Cons:**
- Adds a cross-origin surface that a public, unauthenticated endpoint would then expose to every listed origin.
- Adds a production-versus-development configuration split (the origin list differs per environment), which must be kept correct in each one.
- Solves a problem a same-origin path does not have.

## Consequences

**Positive:**
- No CORS configuration in the backend; nothing to misconfigure per environment on the server side.
- The browser sends simple same-origin requests; no preflight.
- The API path is the same in development, preview and (once routed) production.

**Negative / trade-offs:**
- Any deployment must route `/api` to the backend. This is an explicit requirement on the deployment, and it is not enforced by this repository.
- The dev proxy target is an environment setting (`API_PROXY_TARGET`) that developers may need to override locally via `.mise.local.toml`.

**Risks:**
- **R7, deployment without `/api` routing:** the bundle loads and every search returns a non-2xx response. Mitigation: state the requirement in the deployment's own documentation; `vite preview` runs the same proxy, so a production-build smoke test is possible locally before a deployment exists.
- **Future absolute base URL:** someone sets `VITE_API_BASE_URL` to an absolute host without adding CORS. Mitigation: this ADR; the failure is a browser CORS error at first request, not a silent wrong result.

---

*This ADR was generated during a WellForge spec-driven session. Review and amend before committing.*
