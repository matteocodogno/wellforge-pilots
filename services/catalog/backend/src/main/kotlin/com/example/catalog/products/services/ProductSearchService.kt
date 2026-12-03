package com.example.catalog.products.services

import com.example.catalog.common.model.Result
import com.example.catalog.products.api.ProductSearchApi
import com.example.catalog.products.api.dto.ProductSearchPage
import com.example.catalog.products.api.dto.ProductSearchQuery
import com.example.catalog.products.api.dto.ProductSummary
import com.example.catalog.products.dal.ProductRepository
import org.springframework.stereotype.Service

/**
 * Prefix search over product names.
 *
 * Count and page are two separate statements, deliberately without a transaction: connection
 * acquisition then fails inside the repository's `Result.catching` (a 500 `Internal error`)
 * rather than in a transaction proxy before it, where nothing would map it (AC-2.9).
 */
@Service
class ProductSearchService(private val repository: ProductRepository) : ProductSearchApi {
    override fun search(query: ProductSearchQuery): Result<ProductSearchPage> =
        repository
            .countByNamePrefix(query.prefix)
            .flatMap { total -> itemsWithin(query, total).map { items -> ProductSearchPage.of(items, query, total) } }

    /** The page query is skipped when there is nothing to read: no matches, or a page past the last (AC-1.7, AC-2.7). */
    private fun itemsWithin(
        query: ProductSearchQuery,
        total: Long,
    ): Result<List<ProductSummary>> =
        query
            .takeIf { it.offset < total }
            ?.let { repository.findByNamePrefix(it.prefix, it.size, it.offset) }
            ?: Result.success(emptyList())
}
