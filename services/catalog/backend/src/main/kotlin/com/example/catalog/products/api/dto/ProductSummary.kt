package com.example.catalog.products.api.dto

/** One search hit: the product id and its name exactly as stored. */
data class ProductSummary(
    val id: Long,
    val name: String,
)
