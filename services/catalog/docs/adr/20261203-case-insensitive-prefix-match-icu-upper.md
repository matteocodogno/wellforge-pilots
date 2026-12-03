# 20261203 — Case-insensitive prefix match via ICU-upper key in Postgres

**Date:** 2026-12-03  
**Status:** Accepted  
**Deciders:** Maintainer (approved `specs/20261203-product-name-prefix-search/plan.md` on 2026-12-03)  
**Project:** catalog (WellForge pilot wf003)

---

## Context

Product search by name prefix must ignore letter case, including non-ASCII letters (`ÉCLAIR` must find `éclair`), and must return results in a stable order with `LIMIT`/`OFFSET` paging over up to about 100k rows. The database cluster's locale is not under our control: managed Postgres often initialises with locale `C`, under which `lower()` and `upper()` on the default collation map ASCII only, and the result would differ silently between environments. The same key must also drive the sort order, so that pages are consistent and an index can serve both the filter and the order.

## Decision

We will match and order product names by the key `upper(name COLLATE "und-x-icu") COLLATE "C"`, applied identically to the stored name and to the bound prefix, and back the predicate and the ordering with one expression index on that key. The key is computed by the database, never by the JVM, and the collation is named explicitly rather than inherited from the cluster.

## Failure shape

**What class of mistake does this prevent?** Two sides of one comparison (or a filter and its ordering, or a stored value and the lookup that reads it) are normalised by different rules, so the same input matches in one place and not in another. The rules differ because they depend on something outside the code: the cluster's locale, the JVM's case tables, a library version, or the neighbouring characters of a string. Nothing errors. Results just disagree, and the disagreement passes any test that runs in an environment that happens to share the author's locale.

The symmetric cases are the ones that get missed:
- **Stored side vs query side:** a name written with one normalisation and a prefix read with another. The write side of a normalisation is as dangerous as the read side.
- **Filter vs order:** the same text matched with one rule and sorted with another, so pages skip or repeat rows.
- **Expression vs index:** a query whose expression drifts from the index expression. Nothing fails; the planner quietly stops using the index.
- **Database vs application:** case-folding in an ORM, an `equals(ignoreCase = true)` or `toLowerCase()` in Kotlin, or a `lower()` in SQL, applied to the same user-visible string on different sides of a boundary.

Recognise it by: a case-folding call (`lower`, `upper`, `toLowerCase`, `ignoreCase`, an ORM's `startsWithIgnoreCase`) on a user-visible string with no explicit collation or locale; an index expression or a query predicate edited without the other; and a test that passes only in a UTF-8 locale.

## Options considered

### Option A — `upper(name COLLATE "und-x-icu") COLLATE "C"` with an expression index on the same key (chosen)
Folding is done in Postgres, on both sides, with one function and a named ICU root collation. The `"C"` collation on the folded key gives byte-order sorting, so a prefix `LIKE` can become a btree range scan, and the same key orders results deterministically (code-point order, ties broken by `id`).

**Pros:**
- Independent of the cluster's `LC_CTYPE`; the case-folding rule is a property of the query, not of how `initdb` was run.
- Both sides use the same function, so they cannot fold differently.
- One index serves the filter, the order, and `LIMIT`/`OFFSET`.
- `upper()` has no context-sensitive mappings in the root locale, so `ΚΟΣ` matches `Κοσμος` (`lower()` would map a final sigma differently).

**Cons:**
- Requires the `und-x-icu` collation to exist in every database image, including production (Risk R1).
- An ICU upgrade can change case mappings and stale the index (Risk R2).
- Ordering is code-point order of the folded name, not dictionary order (see Consequences).

### Option B — `lower()` on the default collation
**Pros:** no explicit collation; simplest SQL.
**Cons:** depends on the cluster's locale; under `C`, non-ASCII letters are not folded (`ÉCLAIR` would stop matching `éclair`); `lower()` applies the Greek final-sigma rule, so a prefix ending in `Σ` does not match a name where that letter is medial.

### Option C — `citext`
**Pros:** case-insensitive comparison without writing the expression.
**Cons:** requires an extension; uses the default collation's `lower()`, so it carries the same locale dependency as Option B.

### Option D — application-maintained folded column (`name_folded`)
**Pros:** plain indexed column; no expression matching needed.
**Cons:** two sources of truth for the name; every write path must maintain it; no write path exists in this feature, so it would be maintained by nothing yet.

### Option E — `pg_trgm` GIN index
**Pros:** index-backed case-insensitive matching.
**Cons:** built for *contains* matching, which is a non-goal; cannot serve the ordering, so `LIMIT`/`OFFSET` would sort in memory.

### Option F — jOOQ `startsWithIgnoreCase`
**Pros:** no hand-written SQL.
**Cons:** renders `lower()` on the default collation, with no control over either collation (Option B's dependency, hidden behind the DSL).

## Consequences

**Positive:**
- Case-insensitive matching and ordering produce the same result in every environment that has the ICU collation.
- The search statement can use one expression index for the filter, the order, and paging.
- Every future name-based lookup has a single documented key to copy.

**Negative / trade-offs:**
- The expression in the index and the expression in the query are a pair: changing one without the other silently disables the index. The index is created in a Postgres-only changeset, so the H2 codegen mirror does not carry it.
- Name length is bounded to 1..500 characters by a constraint, so the index entry stays inside the btree entry size limit. An import feature must respect this bound. The bound is a technical limit, not a product rule.
- Sorting is code-point order of the upper-cased name: `APPLE PIE` precedes `APPLE WATCH`, but `ÉCLAIR` sorts after `ZEBRA` because `É` is U+00C9. Dictionary order would need a second, ICU-collated sort that this index cannot serve. The plan reads the spec's "ordered by name ascending, compared ignoring letter case" as code-point order; if the maintainer means dictionary order, this decision must be revisited, not patched.

**Risks:**
- **R1, ICU collation missing in an image:** the migration fails on first run, which surfaces the problem at once. Fallback if production lacks ICU: drop the explicit collation and require a UTF-8 libc `LC_CTYPE`, documented. The integration test for case-insensitive matching must keep guarding the behaviour.
- **R2, ICU upgrade changes case mappings:** Postgres warns on a collation version mismatch. Operations must run `REINDEX` on the index and refresh the collation version after an ICU upgrade.
- **R3, index not used:** the integration test runs `EXPLAIN` with sequential scans disabled, and fails if the index cannot serve the statement jOOQ renders.

---

*This ADR was generated during a WellForge spec-driven session. Review and amend before committing.*
