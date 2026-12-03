# 20261203 — Query parameters parsed as domain input, not bound by the framework

**Date:** 2026-12-03  
**Status:** Accepted  
**Deciders:** Maintainer (approved `specs/20261203-product-name-prefix-search/plan.md` on 2026-12-03)  
**Project:** catalog (WellForge pilot wf003)

---

## Context

The product search endpoint must answer a bad request with a fixed, documented error, and when several parameters are invalid the message must name the first one in a fixed order (`prefix`, then `page`, then `size`). The service's error mapping (`DomainError.toResponse()` in `GlobalExceptionHandler`) returns `{ "message" }` bodies, and that mapping is shared by all endpoints. Spring converts typed controller arguments before any validation runs, so the order of errors depends on framework internals rather than on the contract.

## Decision

We will bind every query parameter of this endpoint as a raw `String?`, and validate all of them in one `Result`-returning smart constructor (`ProductSearchQuery.parse`) that checks them in the contract's order and short-circuits on the first failure. The controller folds the `Result` into a 200 or into the existing `DomainError` response, and no framework exception handler is added for this endpoint.

## Failure shape

**What class of mistake does this prevent?** The framework acts on an input before the domain has seen it, so the rule that decides the outcome is the framework's internal resolution order and conversion behaviour, not the contract. A value is converted, rejected or defaulted by a layer that does not know the business rule, and the error the client receives reflects that layer's order. The defect is silent in the common case and visible only when two things are wrong at once, which is when a contract about "which error first" matters.

The symmetric cases are the ones that get missed:
- **Every input binding, not just query strings:** path variables, headers, form fields and request bodies. A typed binding that runs before validation has the same shape wherever it appears.
- **Message and event consumers:** a typed conversion of a payload before the rule that governs it runs. The consumer is the inbound side of the same boundary.
- **Constructed vs validated:** a rule enforced at the edge only. A value that is built another way (a copy, a second caller in another module, a test helper) skips the rule. The check belongs on the type that carries the value, not on the entry point that happens to call it today.
- **Error side, shared:** a handler added to a global mapping to fix one endpoint changes the error behaviour of every endpoint. The failure that is moved is not the one that was wanted.

Recognise it by: a non-`String` controller parameter on an endpoint whose contract orders errors; `@Min`/`@Max` or other bound annotations on controller arguments; a new `@ExceptionHandler` for a framework exception added to a shared handler; a validated type whose `copy()` or constructor bypasses its check; and a message consumer that converts a payload before validating it.

## Options considered

### Option A — raw `String?` parameters, one ordered `Result` parser (chosen)
`ProductSearchQuery.parse(rawPrefix, rawPage, rawSize): Result<ProductSearchQuery>` is a pure function. The type has a private constructor, so an invalid query cannot be constructed anywhere. Defaults live in the same function. The controller calls `parse(...).flatMap(api::search).fold(...)`.

**Pros:**
- The first-failure order is written in one place and is the contract's order.
- MVC cannot produce a binding error for this endpoint, so every rejection comes from the domain.
- The size bound is a property of the type, so future callers cannot bypass it.
- No change to error handling for other endpoints.

**Cons:**
- Parsing is hand-written; the framework does not generate parameter documentation from the types.
- `spring-boot-starter-validation` stays unused for this endpoint.

### Option B — typed `@RequestParam` + Bean Validation + new MVC exception handlers (rejected)
Typed parameters (`Int`) with `@Min`/`@Max`, plus `@ExceptionHandler`s in `GlobalExceptionHandler` for `MissingServletRequestParameterException`, `MethodArgumentTypeMismatchException` and `HandlerMethodValidationException`.

**Pros:**
- Less hand-written code; idiomatic Spring.
- Parameter constraints appear in the signature.

**Cons:**
- Spring converts arguments before validation, so for `?prefix=&size=abc` the error names `size` rather than `prefix`, which breaks the required order.
- The order depends on Spring's argument resolution, not on the contract.
- The new handlers change error behaviour for every future endpoint as a side effect.

## Consequences

**Positive:**
- The error order for this endpoint is exactly the contract's, and is testable with a single matrix of invalid combinations.
- The validated type cannot be constructed in an invalid state, including from other modules.

**Negative / trade-offs:**
- Each parameter parser must be written and tested by hand. Adding a parameter means updating the single parser and its matrix.
- Endpoints that need a different error order, or that want framework-generated docs, must make the same choice deliberately.

**Risks:**
- **Malformed percent-encoding is rejected by the servlet container before Spring runs** (Tomcat's own 400, with a framework-shaped body). This would break the "only `message`" error body. Mitigation: a real-HTTP integration probe with malformed encoding; if it shows a foreign body, customise the error response for `/api/**` only. That is a deliberate deviation to record, not a silent change to global handling.
- **Repeated parameters** are joined by Spring with `,`, so `?prefix=a&prefix=b` reaches the parser as `a,b`. This is accepted as is, and tests should pin it.

**Updated 2026-12-03:** the malformed-encoding risk above is realised and mitigated. Tomcat rejected `prefix=%zz` with its own 400 before Spring ran, and the body came from Spring Boot's default error shape. Plan amendment A1 (task T21) adds `ApiErrorAttributes`, an `ErrorAttributes` bean in `common/web` that returns `{"message":"Bad request"}` for status 400 under `/api/**` and delegates everything else. It binds no parameter, validates none and decides no order, so it only shapes the body of a rejection that happens before binding exists. It is an error-attributes bean, not an `@ExceptionHandler`, so the "no framework exception handler" rule in Decision still holds. The maintainer accepted that AC-2.6 ("names the first invalid parameter") covers only decodable parameters. An undecodable query string, such as `prefix=%zz&size=abc`, yields the generic `Bad request` and names no parameter. This ADR's status remains Accepted.

---

*This ADR was generated during a WellForge spec-driven session. Review and amend before committing.*
