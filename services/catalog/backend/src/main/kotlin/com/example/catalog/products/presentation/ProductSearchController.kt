package com.example.catalog.products.presentation

import com.example.catalog.common.web.toResponse
import com.example.catalog.products.api.ProductSearchApi
import com.example.catalog.products.api.dto.ProductSearchQuery
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api/products")
class ProductSearchController(private val api: ProductSearchApi) {
    /**
     * `GET /api/products/search?prefix=..&page=..&size=..`
     *
     * All three parameters are bound as raw strings, so Spring cannot reject any of them before
     * [ProductSearchQuery.parse] runs: every rejection comes out of that one ordered validation
     * (the first invalid parameter wins, AC-2.6) as a 400 `{ "message" }`. Failures from the
     * lookup are folded into the generic 500 body by `toResponse()`.
     */
    @GetMapping("/search")
    fun search(
        @RequestParam(name = "prefix", required = false) prefix: String?,
        @RequestParam(name = "page", required = false) page: String?,
        @RequestParam(name = "size", required = false) size: String?,
    ): ResponseEntity<*> =
        ProductSearchQuery
            .parse(prefix, page, size)
            .flatMap(api::search)
            .fold({ ResponseEntity.ok(it) }, { it.toResponse() })
}
