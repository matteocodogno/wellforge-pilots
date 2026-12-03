package com.example.catalog.products.api.dto

import com.example.catalog.common.model.DomainError
import com.example.catalog.common.model.Result

private const val PREFIX_MAX_LENGTH = 100
private const val DEFAULT_PAGE = 0
private const val DEFAULT_SIZE = 20
private const val SIZE_MIN = 1
private const val SIZE_MAX = 100
private val ASCII_INTEGER = Regex("^-?[0-9]+$")

/**
 * A validated product-name prefix search request.
 *
 * The constructor is private and this is deliberately not a `data class`: `copy()` would let a
 * caller bypass [parse], and the bounds (notably `size <= 100`, which keeps every query
 * bounded) must be properties of the type, not of the HTTP edge.
 */
class ProductSearchQuery private constructor(
    val prefix: String,
    val page: Int,
    val size: Int,
) {
    /** Row offset of the page. Computed as a `Long` so `page * size` cannot overflow `Int`. */
    val offset: Long get() = page.toLong() * size

    companion object {
        /**
         * Validates the three raw query-string values, in the order `prefix`, `page`, `size`:
         * the first failing parameter is the one named in the message (AC-2.6). The values stay
         * raw strings on purpose, so a type mismatch cannot pre-empt an earlier parameter's
         * validation. Messages are fixed strings and never echo the submitted value (AC-2.8).
         *
         * @param rawPrefix the `prefix` parameter, `null` when absent; trimmed before use
         * @param rawPage the `page` parameter, `null` or empty for the default (0)
         * @param rawSize the `size` parameter, `null` or empty for the default (20)
         * @return the query, or a `ValidationError` naming the first invalid parameter
         */
        fun parse(
            rawPrefix: String?,
            rawPage: String?,
            rawSize: String?,
        ): Result<ProductSearchQuery> =
            parsePrefix(rawPrefix).flatMap { prefix ->
                parsePage(rawPage).flatMap { page ->
                    parseSize(rawSize).map { size -> ProductSearchQuery(prefix, page, size) }
                }
            }

        private fun invalid(message: String): Result<Nothing> = Result.failure(DomainError.ValidationError(message))

        private fun parsePrefix(raw: String?): Result<String> =
            raw
                ?.trim()
                ?.let { trimmed ->
                    when {
                        trimmed.isEmpty() -> invalid("prefix must not be blank")
                        trimmed.length > PREFIX_MAX_LENGTH -> invalid("prefix must be at most $PREFIX_MAX_LENGTH characters")
                        // Postgres cannot bind NUL in a text value; without this rule it would be a 500.
                        trimmed.contains('\u0000') -> invalid("prefix contains an unsupported character")
                        else -> Result.success(trimmed)
                    }
                } ?: invalid("prefix is required")

        private fun parsePage(raw: String?): Result<Int> =
            parseInt(raw, DEFAULT_PAGE, 0..Int.MAX_VALUE, "page must be a non-negative integer")

        private fun parseSize(raw: String?): Result<Int> =
            parseInt(raw, DEFAULT_SIZE, SIZE_MIN..SIZE_MAX, "size must be an integer between $SIZE_MIN and $SIZE_MAX")

        /** Absent or empty falls back to [default]; anything else must be an ASCII decimal in [range]. */
        private fun parseInt(
            raw: String?,
            default: Int,
            range: IntRange,
            message: String,
        ): Result<Int> =
            raw
                ?.takeUnless { it.isEmpty() }
                ?.let { text ->
                    text
                        .takeIf { ASCII_INTEGER.matches(it) }
                        ?.toIntOrNull()
                        ?.takeIf { it in range }
                        ?.let { Result.success(it) }
                        ?: invalid(message)
                } ?: Result.success(default)
    }
}
