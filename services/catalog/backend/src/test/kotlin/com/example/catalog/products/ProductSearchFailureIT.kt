package com.example.catalog.products

import com.example.catalog.AbstractIntegrationTest
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import io.kotest.matchers.string.shouldNotContain
import org.jooq.DSLContext
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.boot.test.web.server.LocalServerPort
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse

/**
 * BI2 (AC-2.9): a real SQL failure ends as a generic 500, and the cause is logged, not returned.
 * The table is renamed away for the duration of one request; failsafe runs classes sequentially,
 * so no other IT sees the rename, and `@AfterEach` always renames it back.
 */
@ExtendWith(OutputCaptureExtension::class)
class ProductSearchFailureIT : AbstractIntegrationTest() {
    @LocalServerPort
    private var port: Int = 0

    @Autowired
    private lateinit var dsl: DSLContext

    @AfterEach
    fun restoreTable() {
        dsl.execute("alter table if exists products_offline rename to products")
    }

    @Test
    fun `a failing query is a generic 500 and the cause is logged, not returned (AC-2-9)`(output: CapturedOutput) {
        dsl.execute("alter table products rename to products_offline")

        val request = HttpRequest.newBuilder(URI.create("http://localhost:$port/api/products/search?prefix=app")).GET().build()
        val response = HttpClient.newHttpClient().send(request, HttpResponse.BodyHandlers.ofString())

        response.statusCode() shouldBe 500
        response.body() shouldBe """{"message":"Internal error"}"""
        output.all shouldContain "Database error"
        output.all shouldContain "products"
        response.body() shouldNotContain "products"
    }
}
