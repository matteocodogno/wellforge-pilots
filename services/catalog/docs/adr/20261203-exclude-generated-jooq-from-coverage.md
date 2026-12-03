# 20261203 — Exclude generated jOOQ code from JaCoCo coverage

**Date:** 2026-12-03  
**Status:** Accepted  
**Deciders:** Maintainer (approved `specs/20261203-product-name-prefix-search/plan.md` on 2026-12-03)  
**Project:** catalog (WellForge pilot wf003)

---

## Context

The backend's 80% line-coverage gate (production rigor tier) is computed by JaCoCo over the unit-test lane. jOOQ generates the `dal.jooq` package from the Liquibase changelogs (`Keys`, `Public`, `DefaultCatalog`, one table class and one record class per table). Most of that generated code is never called by hand-written code, so each schema change adds missed lines that the feature team did not write and cannot meaningfully test. The threshold itself is set by the quality-gate policy, not by this feature.

## Decision

We will exclude `com.example.catalog.dal.jooq` from the JaCoCo report and check, keeping the 80% threshold unchanged. Every hand-written class in the service must have its own unit test, and generated code is verified through the schema changelog and the integration tests, not through coverage.

## Failure shape

**What class of mistake does this prevent?** A metric whose denominator includes code that nobody writes or intends to test. The team then starts writing to the number instead of to the behaviour: tests that call generated accessors, constructors and setters to lift the percentage, and that cannot fail because there is nothing in them to get wrong. The coverage figure looks healthy while the behaviour it was meant to guard is unchecked. The same pressure appears on the gate side: when a metric fails for reasons that are not the team's, the easy response is to change the gate rather than the cause.

The symmetric cases are the ones that get missed:
- **Excluded from the metric is not excluded from verification.** Generated code is correct only if its input is correct. Here the input is the schema changelog, so it must be verified by the integration tests and the codegen run, not by dropping it from the report.
- **Narrow vs broad exclusion:** a pattern that matches a generated package by name can also match a hand-written package with a similar path (`dal`, `*Record*`, `*Table*`). The exclusion must be as narrow as the generated package.
- **Gate vs measurement:** lowering a threshold, or excluding a package, to make a red gate pass is the same move at two levels. Both change what the gate says without changing what the code does.

Recognise it by: a new exclude pattern in coverage configuration; a test whose assertions are only on getters, setters or constructors; a threshold or exclude changed in the same change that makes a gate pass; a generated package appearing in a report; and a pattern broader than the generated package it was written for.

## Options considered

### Option A — exclude `com.example.catalog.dal.jooq` from JaCoCo (chosen)
The exclude sits next to the existing `common/model/Result*` exclude, with a comment in the same style. The threshold is unchanged.

**Pros:**
- Coverage counts only code the team writes.
- Schema changes do not move the metric.
- Forces every hand-written class to have a unit test, which is the behaviour the gate is meant to check.

**Cons:**
- Generated code is no longer measured; a generation problem must be caught by the integration tests and codegen, not by coverage.
- The exclude is a configuration line that someone must keep narrow.

### Option B — measure generated code (rejected)
**Pros:**
- No configuration change; the report is complete.

**Cons:**
- Every schema change penalises the metric with code the team did not write.
- Invites tests that call generated methods to lift the number and cannot fail.

### Option C — lower the coverage threshold (rejected)
**Pros:**
- Makes the gate pass without changing the report.

**Cons:**
- The threshold is set by the quality-gate policy, not by this feature, so it is not ours to change.
- Lowering it weakens the check for all hand-written code, not only for generated code.

## Consequences

**Positive:**
- The 80% gate measures hand-written code, so a red gate means a real gap.
- Regenerating jOOQ sources after a schema change does not change the coverage figure.

**Negative / trade-offs:**
- Generated code is not visible in coverage reports. Schema defects are caught only by integration tests and the codegen step.
- The integration tests run in the failsafe lane, which the coverage gate does not measure, so every hand-written class still needs a unit test to count toward the gate.

**Risks:**
- **R11, gate still red after the exclude:** a class reachable only through integration tests has no unit coverage. Mitigation: measure with the gate's own command before the quality review, and give each such class a unit test.
- **Exclude broadens over time:** someone adds a broader pattern to fix an unrelated gap. Mitigation: review changes to the coverage exclude list as a gate change, not as a configuration tidy-up.

---

*This ADR was generated during a WellForge spec-driven session. Review and amend before committing.*
