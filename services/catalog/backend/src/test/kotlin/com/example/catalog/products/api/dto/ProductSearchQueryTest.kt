package com.example.catalog.products.api.dto

import com.example.catalog.common.model.DomainError
import com.example.catalog.common.model.Result
import io.kotest.matchers.shouldBe
import io.kotest.matchers.types.shouldBeInstanceOf
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.ValueSource

/** BU1 (plan test strategy): defaults, trim, bounds, exact messages, first-failure order. */
class ProductSearchQueryTest {
    private fun parse(
        prefix: String? = "apple",
        page: String? = null,
        size: String? = null,
    ): Result<ProductSearchQuery> = ProductSearchQuery.parse(prefix, page, size)

    private fun ok(result: Result<ProductSearchQuery>): ProductSearchQuery =
        result.shouldBeInstanceOf<Result.Success<ProductSearchQuery>>().value

    private fun messageOf(result: Result<ProductSearchQuery>): String =
        result
            .shouldBeInstanceOf<Result.Failure>()
            .error
            .shouldBeInstanceOf<DomainError.ValidationError>()
            .message

    @Test
    fun `defaults page to 0 and size to 20 when omitted (AC-1-10)`() {
        val query = ok(parse(page = null, size = null))
        query.prefix shouldBe "apple"
        query.page shouldBe 0
        query.size shouldBe 20
    }

    @Test
    fun `empty page and size fall back to the defaults`() {
        val query = ok(parse(page = "", size = ""))
        query.page shouldBe 0
        query.size shouldBe 20
    }

    @Test
    fun `prefix is trimmed (AC-1-9)`() {
        ok(parse(prefix = "  apple  ")).prefix shouldBe "apple"
        ok(parse(prefix = "  apple w ")).prefix shouldBe "apple w"
    }

    @Test
    fun `explicit page and size are echoed`() {
        val query = ok(parse(page = "3", size = "100"))
        query.page shouldBe 3
        query.size shouldBe 100
    }

    @Test
    fun `missing prefix is rejected (AC-2-1)`() {
        messageOf(parse(prefix = null)) shouldBe "prefix is required"
    }

    @ParameterizedTest
    @ValueSource(strings = ["", " ", "   ", "\t\n"])
    fun `blank prefix is rejected (AC-2-2)`(raw: String) {
        messageOf(parse(prefix = raw)) shouldBe "prefix must not be blank"
    }

    @Test
    fun `prefix length bound is 100 after trim (AC-2-3)`() {
        ok(parse(prefix = "a")).prefix shouldBe "a"
        ok(parse(prefix = "a".repeat(100))).prefix.length shouldBe 100
        ok(parse(prefix = "  " + "a".repeat(100) + "  ")).prefix.length shouldBe 100
        messageOf(parse(prefix = "a".repeat(101))) shouldBe "prefix must be at most 100 characters"
    }

    @Test
    fun `prefix length is counted in UTF-16 code units`() {
        // U+1F34E is a surrogate pair: 50 of them are 100 code units, 51 are 102.
        val apple = "🍎"
        ok(parse(prefix = apple.repeat(50))).prefix.length shouldBe 100
        messageOf(parse(prefix = apple.repeat(51))) shouldBe "prefix must be at most 100 characters"
    }

    @Test
    fun `prefix with a NUL character is rejected`() {
        messageOf(parse(prefix = "app\u0000le")) shouldBe "prefix contains an unsupported character"
    }

    @Test
    fun `size bounds are 1 and 100 (AC-2-4)`() {
        ok(parse(size = "1")).size shouldBe 1
        ok(parse(size = "100")).size shouldBe 100
        listOf("0", "101", "-1", "abc", "2.5", " 5", "+5", "٣", "99999999999").forEach {
            messageOf(parse(size = it)) shouldBe "size must be an integer between 1 and 100"
        }
    }

    @Test
    fun `page must be a non-negative integer (AC-2-5)`() {
        ok(parse(page = "0")).page shouldBe 0
        ok(parse(page = "2147483647")).page shouldBe Int.MAX_VALUE
        listOf("-1", "abc", "1.5", " 1", "+1", "2147483648", "99999999999999999999").forEach {
            messageOf(parse(page = it)) shouldBe "page must be a non-negative integer"
        }
    }

    @Test
    fun `the first invalid parameter in prefix, page, size order is named (AC-2-6)`() {
        messageOf(parse(prefix = " ", page = "abc", size = "0")) shouldBe "prefix must not be blank"
        messageOf(parse(prefix = "ok", page = "-1", size = "abc")) shouldBe
            "page must be a non-negative integer"
        messageOf(parse(prefix = null, page = null, size = "abc")) shouldBe "prefix is required"
        messageOf(parse(prefix = "", page = null, size = "abc")) shouldBe "prefix must not be blank"
        messageOf(parse(prefix = "ok", page = null, size = "abc")) shouldBe
            "size must be an integer between 1 and 100"
    }

    @Test
    fun `no rejection message echoes the submitted value (AC-2-8)`() {
        val secret = "SECRET-" + "x".repeat(100)
        messageOf(parse(prefix = secret)).contains("SECRET") shouldBe false
        messageOf(parse(page = "SECRET")).contains("SECRET") shouldBe false
        messageOf(parse(size = "SECRET")).contains("SECRET") shouldBe false
    }

    @Test
    fun `offset is computed as a Long so it cannot overflow`() {
        val query = ok(parse(page = "2147483647", size = "100"))
        query.offset shouldBe 2_147_483_647L * 100L
    }
}
