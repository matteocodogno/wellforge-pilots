package com.example.catalog.products.api

import com.example.catalog.common.model.Result
import com.example.catalog.products.api.dto.ProductSearchPage
import com.example.catalog.products.api.dto.ProductSearchQuery

/** Product search capability of the `products` module. */
interface ProductSearchApi {
    /**
     * Returns the page of products whose name starts with the query prefix, ignoring letter case.
     *
     * A page past the last one is a success with empty items and the real totals.
     *
     * @param query an already validated query (see [ProductSearchQuery.parse])
     * @return the page, or a `DatabaseError`/`UnexpectedError` when the lookup fails
     */
    fun search(query: ProductSearchQuery): Result<ProductSearchPage>
}
