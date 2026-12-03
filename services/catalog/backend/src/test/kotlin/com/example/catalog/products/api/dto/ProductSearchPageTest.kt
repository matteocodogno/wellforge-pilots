package com.example.catalog.products.api.dto

import com.example.catalog.common.model.Result
import io.kotest.matchers.shouldBe
import io.kotest.matchers.types.shouldBeInstanceOf
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource

class ProductSearchPageTest {
    private fun query(
        page: Int = 0,
        size: Int = 20,
    ): ProductSearchQuery =
        ProductSearchQuery
            .parse("apple", page.toString(), size.toString())
            .shouldBeInstanceOf<Result.Success<ProductSearchQuery>>()
            .value

    @ParameterizedTest
    @CsvSource("0,0", "1,1", "20,1", "21,2", "45,3", "40,2", "41,3")
    fun `totalPages is ceil(total over size), 0 when empty (AC-1-6)`(
        total: Long,
        expectedPages: Long,
    ) {
        ProductSearchPage.of(emptyList(), query(), total).totalPages shouldBe expectedPages
    }

    @Test
    fun `page echoes the query and carries the items and total`() {
        val items = listOf(ProductSummary(12, "apple pie"), ProductSummary(7, "Apple Watch"))
        val page = ProductSearchPage.of(items, query(page = 3, size = 5), 45)
        page shouldBe ProductSearchPage(items, page = 3, size = 5, totalElements = 45, totalPages = 9)
    }
}
