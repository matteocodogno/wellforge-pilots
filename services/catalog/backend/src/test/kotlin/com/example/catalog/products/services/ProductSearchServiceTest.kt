package com.example.catalog.products.services

import com.example.catalog.common.model.DomainError
import com.example.catalog.common.model.Result
import com.example.catalog.products.api.dto.ProductSearchPage
import com.example.catalog.products.api.dto.ProductSearchQuery
import com.example.catalog.products.api.dto.ProductSummary
import com.example.catalog.products.dal.ProductRepository
import io.kotest.matchers.shouldBe
import io.kotest.matchers.types.shouldBeInstanceOf
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource

/** BU4: totals, page skipping and error propagation, with the repository mocked. */
class ProductSearchServiceTest {
    private val repository = mockk<ProductRepository>()
    private val service = ProductSearchService(repository)

    private fun query(
        page: Int = 0,
        size: Int = 20,
    ): ProductSearchQuery =
        ProductSearchQuery
            .parse("app", page.toString(), size.toString())
            .shouldBeInstanceOf<Result.Success<ProductSearchQuery>>()
            .value

    private fun pageOf(result: Result<ProductSearchPage>): ProductSearchPage =
        result.shouldBeInstanceOf<Result.Success<ProductSearchPage>>().value

    @ParameterizedTest
    @CsvSource("0,0", "1,1", "20,1", "21,2", "45,3")
    fun `totalPages follows the count (AC-1-6)`(
        total: Long,
        expectedPages: Long,
    ) {
        every { repository.countByNamePrefix("app") } returns Result.success(total)
        every { repository.findByNamePrefix("app", any(), any()) } returns Result.success(emptyList())

        val page = pageOf(service.search(query()))

        page.totalElements shouldBe total
        page.totalPages shouldBe expectedPages
    }

    @Test
    fun `returns the items of the requested page with the query's offset and limit`() {
        val items = listOf(ProductSummary(2, "apple pie"), ProductSummary(1, "Apple Watch"))
        every { repository.countByNamePrefix("app") } returns Result.success(45)
        every { repository.findByNamePrefix("app", 20, 20L) } returns Result.success(items)

        val page = pageOf(service.search(query(page = 1, size = 20)))

        page shouldBe ProductSearchPage(items, page = 1, size = 20, totalElements = 45, totalPages = 3)
    }

    @Test
    fun `the page query is not run when nothing matches (AC-1-7)`() {
        every { repository.countByNamePrefix("app") } returns Result.success(0)

        val page = pageOf(service.search(query()))

        page shouldBe ProductSearchPage(emptyList(), page = 0, size = 20, totalElements = 0, totalPages = 0)
        verify(exactly = 0) { repository.findByNamePrefix(any(), any(), any()) }
    }

    @Test
    fun `a page past the end is empty with the real totals and no page query (AC-2-7)`() {
        every { repository.countByNamePrefix("app") } returns Result.success(45)

        val page = pageOf(service.search(query(page = 3, size = 20)))

        page shouldBe ProductSearchPage(emptyList(), page = 3, size = 20, totalElements = 45, totalPages = 3)
        verify(exactly = 0) { repository.findByNamePrefix(any(), any(), any()) }
    }

    @Test
    fun `the last partial page is still queried`() {
        every { repository.countByNamePrefix("app") } returns Result.success(45)
        every { repository.findByNamePrefix("app", 20, 40L) } returns Result.success(listOf(ProductSummary(9, "apple")))

        pageOf(service.search(query(page = 2, size = 20))).items shouldBe listOf(ProductSummary(9, "apple"))
    }

    @Test
    fun `a count failure propagates unchanged and skips the page query (AC-2-9)`() {
        val failure = Result.failure<Long>(DomainError.DatabaseError("count failed"))
        every { repository.countByNamePrefix("app") } returns failure

        service.search(query()) shouldBe failure
        verify(exactly = 0) { repository.findByNamePrefix(any(), any(), any()) }
    }

    @Test
    fun `a page query failure propagates unchanged (AC-2-9)`() {
        val failure = Result.failure<List<ProductSummary>>(DomainError.UnexpectedError("page failed"))
        every { repository.countByNamePrefix("app") } returns Result.success(45)
        every { repository.findByNamePrefix("app", 20, 0L) } returns failure

        service.search(query()) shouldBe failure
    }
}
