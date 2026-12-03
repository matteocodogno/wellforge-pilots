package com.example.catalog.products.dal

import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test

/** BU2 (AC-1.8): `\`, `%` and `_` are literals in a prefix, never LIKE wildcards. */
class LikePatternTest {
    @Test
    fun `percent is escaped`() {
        escapeLikePattern("100%") shouldBe "100\\%"
    }

    @Test
    fun `underscore is escaped`() {
        escapeLikePattern("a_") shouldBe "a\\_"
    }

    @Test
    fun `backslash is escaped`() {
        escapeLikePattern("a\\") shouldBe "a\\\\"
    }

    @Test
    fun `backslash is escaped before percent so the escape char is not doubled twice`() {
        // input: \%   ->   \\\%   (escaped backslash, then escaped percent)
        escapeLikePattern("\\%") shouldBe "\\\\\\%"
    }

    @Test
    fun `text without metacharacters is unchanged`() {
        escapeLikePattern("Apple Watch é") shouldBe "Apple Watch é"
        escapeLikePattern("") shouldBe ""
    }

    @Test
    fun `every metacharacter in a mixed string is escaped`() {
        escapeLikePattern("a_b%c\\d") shouldBe "a\\_b\\%c\\\\d"
    }
}
