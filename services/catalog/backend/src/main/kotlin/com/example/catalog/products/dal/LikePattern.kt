package com.example.catalog.products.dal

/**
 * Escapes [raw] so it matches literally inside a SQL `LIKE ... ESCAPE '\'` pattern (AC-1.8).
 *
 * The backslash is escaped first (it is the escape character itself), then `%` and `_`. A single
 * pass over the characters does that in one go and cannot double-escape the backslashes it adds.
 * The result is **bound** as a parameter, never inlined, so quoting is not this function's job.
 */
internal fun escapeLikePattern(raw: String): String =
    buildString(raw.length) {
        raw.forEach { char ->
            char.takeIf { it == '\\' || it == '%' || it == '_' }?.let { append('\\') }
            append(char)
        }
    }
