package com.example.catalog.products.api.dto

/**
 * One page of search results, serialized as the `GET /api/products/search` 200 body.
 *
 * `items` is empty (never null) when nothing matches or the page is past the last one.
 */
data class ProductSearchPage(
    val items: List<ProductSummary>,
    val page: Int,
    val size: Int,
    val totalElements: Long,
    val totalPages: Long,
) {
    companion object {
        /** Builds the page for [query]; `totalPages` is `ceil(totalElements / size)`, 0 when there are no matches. */
        fun of(
            items: List<ProductSummary>,
            query: ProductSearchQuery,
            totalElements: Long,
        ): ProductSearchPage =
            ProductSearchPage(
                items = items,
                page = query.page,
                size = query.size,
                totalElements = totalElements,
                totalPages = (totalElements + query.size - 1) / query.size,
            )
    }
}
