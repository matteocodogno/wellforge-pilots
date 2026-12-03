package com.example.catalog.products.dal

import com.example.catalog.common.model.DomainError
import com.example.catalog.common.model.Result
import com.example.catalog.dal.jooq.tables.Products.Companion.PRODUCTS
import com.example.catalog.products.api.dto.ProductSummary
import org.jooq.Condition
import org.jooq.DSLContext
import org.jooq.Field
import org.jooq.impl.DSL
import org.springframework.stereotype.Repository

/**
 * Case-insensitive name-prefix key: `upper(name COLLATE "und-x-icu") COLLATE "C"`.
 *
 * ICU `upper()` makes the folding a property of the query, not of the cluster's `LC_CTYPE`; the
 * trailing `COLLATE "C"` lets Postgres turn `LIKE 'ABC%'` into a btree range scan, and gives a
 * deterministic code-point order. It must stay byte-identical to the expression of index
 * `products_name_prefix_idx` (migration 002), or the planner will not use the index.
 */
private val NAME_KEY: Field<String> =
    DSL.field("upper({0} collate \"und-x-icu\") collate \"C\"", String::class.java, PRODUCTS.NAME)

/**
 * `key LIKE upper(<prefix>) || '%' ESCAPE '\'`. The prefix goes through the same ICU `upper()` as
 * the name, so the two sides cannot fold differently. Its result is re-collated to "C": Postgres
 * rejects a LIKE whose two sides carry different explicit collations. The escaped prefix is
 * **bound**, never inlined, and the `%` is the pattern's only wildcard (AC-1.8).
 */
private fun startsWith(prefix: String): Condition =
    DSL.condition(
        "{0} like (upper(cast({1} as text) collate \"und-x-icu\") collate \"C\") || '%' escape '\\'",
        NAME_KEY,
        DSL.`val`(escapeLikePattern(prefix)),
    )

/** Read side of the `products` table. Records never leave this package: rows map to [ProductSummary]. */
@Repository
class ProductRepository(private val dsl: DSLContext) {
    /** Number of products whose name starts with [prefix], ignoring letter case. */
    fun countByNamePrefix(prefix: String): Result<Long> =
        query {
            checkNotNull(
                dsl
                    .select(DSL.count())
                    .from(PRODUCTS)
                    .where(startsWith(prefix))
                    .fetchSingle(0, Long::class.java),
            )
        }

    /**
     * One page of products whose name starts with [prefix], ignoring letter case, ordered by the
     * case-folded name in code-point order then `id` (AC-1.5), so pages never overlap or skip.
     */
    fun findByNamePrefix(
        prefix: String,
        limit: Int,
        offset: Long,
    ): Result<List<ProductSummary>> =
        query {
            dsl
                .select(PRODUCTS.ID, PRODUCTS.NAME)
                .from(PRODUCTS)
                .where(startsWith(prefix))
                .orderBy(NAME_KEY, PRODUCTS.ID)
                .limit(limit)
                .offset(offset)
                .fetch { row -> ProductSummary(checkNotNull(row[PRODUCTS.ID]), checkNotNull(row[PRODUCTS.NAME])) }
        }

    /**
     * Runs [block] inside `Result.catching`. jOOQ's own `DataAccessException` is mapped here too,
     * so the outcome does not depend on whether Spring's exception translator is registered.
     */
    private fun <T> query(block: () -> T): Result<T> =
        Result.catching(block).mapError { error ->
            (error.cause as? org.jooq.exception.DataAccessException)
                ?.let { DomainError.DatabaseError(it.message ?: "Unknown database error", it) }
                ?: error
        }
}
