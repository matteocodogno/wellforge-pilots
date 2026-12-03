# 20261203 — jOOQ renders identifiers in lower case to match Postgres

**Date:** 2026-12-03  
**Status:** Accepted  
**Deciders:** Maintainer (approved amendment A3 of `specs/20261203-product-name-prefix-search/plan.md` on 2026-12-03)  
**Project:** catalog (WellForge pilot wf003)

---

## Context

The jOOQ classes are generated from the H2 mirror of the schema, where unquoted identifiers are upper-cased, so the generated code names objects as `"PRODUCTS"."NAME"`. The runtime database is Postgres, which folds unquoted identifiers to lower case, so the real objects are `products.name`, and the quoted upper-case names do not exist there. The rule is needed for every module, not for one endpoint, because every generated table and column reaches the database the same way.

## Decision

We will render every jOOQ identifier in lower case by applying `RenderNameCase.LOWER` through the single `DefaultConfigurationCustomizer` in `common/config`, exposed as `Settings.withCatalogDefaults()`. Every context that renders SQL must take these settings, so the generated classes built from the H2 mirror address the same tables as the Postgres runtime.

## Failure shape

**What class of mistake does this prevent?** A name is spelled under one system's case-folding rules and resolved under another's. Each side looks right on its own: the generated artifacts match a mirror of the schema, and the runtime database matches its own rules, yet the text sent to the runtime names something else or nothing. Nothing fails at build time. The defect appears only on the path that renders the name against the real target, so a green run that never reaches that target proves nothing about the names.

The symmetric cases are the ones that get missed:
- **Read and write:** a select, and an insert, update or delete, render the same names. Fixing the case for one kind of statement leaves the other wrong.
- **Generator side and runtime side:** a definition written under the folding rules of a mirror and executed against the real database. The reverse holds too: a generator that reads the real database, used with a runtime that expects another spelling.
- **Primary context and every other context:** a second connection, a context built by hand in a test or batch job, or a helper that renders SQL to compare strings. Each builds its own settings, and any that skip the shared rule render differently from the application.

Recognise it by: generated identifiers in one case while the target database folds to another; a context created without the shared settings; a changelog that quotes or mixes the case of an identifier; and a test that asserts on rendered SQL but never executes it against the real target.

## Options considered

### Option A — `RenderNameCase.LOWER` through one `DefaultConfigurationCustomizer` (chosen)
The customizer applies `Settings.withCatalogDefaults()` to the `DSLContext` that Spring Boot auto-configures. Tests that render SQL reuse the same extension, as the KDoc of `CommonConfiguration` states.

**Pros:**
- The generated classes built from the H2 mirror render names that exist in Postgres, with no quoting rule in each changelog.
- The rule is written once, and every context created through the auto-configured bean shares it.
- Implemented in T5 (plan amendment A3).

**Cons:**
- Holds only for contexts that take the setting. A context built elsewhere renders upper-case names.
- Assumes H2 folds unquoted identifiers to upper case and Postgres to lower case. A change to either database's folding requires revisiting this decision.

### Option B — `RenderQuotedNames.NEVER`
Stop quoting rendered names, so the database's own folding applies.

**Pros:**
- Works today, according to the plan, with no case setting to maintain.

**Cons:**
- A reserved-word or mixed-case identifier breaks at runtime only. The failure appears on the path that runs the statement, not in code generation or in a unit test.

### Option C — generate jOOQ from a Testcontainers Postgres
Generate the classes from the database that runs the queries.

**Pros:**
- The generated names come from the real database, so no case rule is needed.

**Cons:**
- Drops the H2 mirror that the dual-DBMS convention in `AGENTS.md` prescribes.
- Code generation needs Docker at build time.

### Option D — quoted lower-case identifiers in every H2 changelog
Write each mirror identifier quoted and lower-case, so the mirror and Postgres agree without a runtime setting.

**Pros:**
- No setting is needed at runtime.

**Cons:**
- A rule that every future changelog must remember.

## Consequences

**Positive:**
- The generated classes and the hand-written SQL address the same tables and columns in the H2 mirror and in the Postgres runtime.
- One setting, in one place, governs every context created through the auto-configured bean.

**Negative / trade-offs:**
- Every context that does not come from the auto-configured bean must apply `withCatalogDefaults()` itself. Nothing in the type system enforces this.
- The rule was checked for plain, unquoted, lower-case identifiers in the changelogs. A quoted or mixed-case identifier in either changelog is outside what it was checked against.
- Choosing identifiers that are not reserved words remains the author's job. The setting does not remove that need.

**Risks:**
- **A context outside the shared settings renders upper-case names and fails only at runtime.** Mitigation: `withCatalogDefaults()` is the one extension point, and the integration test (BI1) executes the search statement against Postgres, so a unit-only rendering test cannot be the only check.
- **The code generator later reads the real database (Option C).** The setting then becomes unnecessary or wrong. Revisit this ADR at that point.
- **A new changelog uses quoted or mixed-case identifiers.** The generated names may not match the lower-case rendering. Keep identifiers unquoted and lower-case in both changelog files, or record a new decision.

---

*This ADR was generated during a WellForge spec-driven session. Review and amend before committing.*
