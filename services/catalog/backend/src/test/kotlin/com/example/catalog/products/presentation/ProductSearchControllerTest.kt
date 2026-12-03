package com.example.catalog.products.presentation

import com.example.catalog.common.model.DomainError
import com.example.catalog.common.model.Result
import com.example.catalog.common.web.ErrorResponse
import com.example.catalog.products.api.ProductSearchApi
import com.example.catalog.products.api.dto.ProductSearchPage
import com.example.catalog.products.api.dto.ProductSearchQuery
import com.example.catalog.products.api.dto.ProductSummary
import io.kotest.matchers.shouldBe
import io.mockk.every
import io.mockk.mockk
import io.mockk.slot
import io.mockk.verify
import org.junit.jupiter.api.Test

/** BU5: the controller folds a `Result` into 200 / 400 / 500 and never reaches the API on bad input. */
class ProductSearchControllerTest {
    private val api = mockk<ProductSearchApi>()
    private val controller = ProductSearchController(api)

    @Test
    fun `a successful search is a 200 with the page as the body`() {
        val page =
            ProductSearchPage(
                items = listOf(ProductSummary(12, "apple pie"), ProductSummary(7, "Apple Watch")),
                page = 0,
                size = 20,
                totalElements = 2,
                totalPages = 1,
            )
        val seen = slot<ProductSearchQuery>()
        every { api.search(capture(seen)) } returns Result.success(page)

        val response = controller.search(" app ", null, "5")

        response.statusCode.value() shouldBe 200
        response.body shouldBe page
        seen.captured.prefix shouldBe "app"
        seen.captured.page shouldBe 0
        seen.captured.size shouldBe 5
    }

    @Test
    fun `an invalid query is a 400 with only the message, and the API is not called (AC-2-8)`() {
        val response = controller.search(null, "0", "20")

        response.statusCode.value() shouldBe 400
        response.body shouldBe ErrorResponse("prefix is required")
        verify(exactly = 0) { api.search(any()) }
    }

    @Test
    fun `the first invalid parameter is the one named`() {
        controller.search("", "abc", "0").body shouldBe ErrorResponse("prefix must not be blank")
        controller.search("ok", "-1", "abc").body shouldBe ErrorResponse("page must be a non-negative integer")
    }

    @Test
    fun `a database failure is a 500 with the generic body, whatever the cause says (AC-2-9)`() {
        every { api.search(any()) } returns Result.failure(DomainError.DatabaseError("relation \"products\" does not exist"))

        val response = controller.search("app", null, null)

        response.statusCode.value() shouldBe 500
        response.body shouldBe ErrorResponse("Internal error")
    }

    @Test
    fun `an unexpected failure is a 500 with the generic body (AC-2-9)`() {
        every { api.search(any()) } returns Result.failure(DomainError.UnexpectedError("NPE somewhere"))

        val response = controller.search("app", null, null)

        response.statusCode.value() shouldBe 500
        response.body shouldBe ErrorResponse("Internal error")
    }
}
