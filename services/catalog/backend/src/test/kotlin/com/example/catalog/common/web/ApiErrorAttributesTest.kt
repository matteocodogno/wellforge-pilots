package com.example.catalog.common.web

import io.kotest.matchers.collections.shouldContainAll
import io.kotest.matchers.shouldBe
import jakarta.servlet.RequestDispatcher
import org.junit.jupiter.api.Test
import org.springframework.boot.web.error.ErrorAttributeOptions
import org.springframework.mock.web.MockHttpServletRequest
import org.springframework.web.context.request.ServletWebRequest

class ApiErrorAttributesTest {
    private val attributes = ApiErrorAttributes()
    private val options = ErrorAttributeOptions.defaults()

    private fun errorDispatch(
        uri: String,
        status: Int,
        contextPath: String = "",
        exception: Throwable? = null,
    ): Map<String, Any?> {
        val request = MockHttpServletRequest()
        request.contextPath = contextPath
        request.setAttribute(RequestDispatcher.ERROR_REQUEST_URI, uri)
        request.setAttribute(RequestDispatcher.ERROR_STATUS_CODE, status)
        if (exception != null) {
            request.setAttribute(RequestDispatcher.ERROR_EXCEPTION, exception)
            request.setAttribute(RequestDispatcher.ERROR_MESSAGE, exception.message)
        }
        return attributes.getErrorAttributes(ServletWebRequest(request), options)
    }

    @Test
    fun `a 400 under api returns exactly the fixed message, whatever the container said`() {
        val leaky = IllegalArgumentException("org.apache.tomcat select * from products where name like '%zz'")

        errorDispatch("/api/products/search", 400, exception = leaky) shouldBe mapOf("message" to "Bad request")
        errorDispatch("/api/products/search", 400) shouldBe mapOf("message" to "Bad request")
    }

    @Test
    fun `the bare api path is covered`() {
        errorDispatch("/api", 400) shouldBe mapOf("message" to "Bad request")
    }

    @Test
    fun `404 and 500 under api keep the default body`() {
        listOf(404, 500).forEach { status ->
            val body = errorDispatch("/api/products/search", status)
            body.keys.shouldContainAll("timestamp", "status", "error", "path")
            body["status"] shouldBe status
        }
    }

    @Test
    fun `400 outside api keeps the default body`() {
        listOf("/", "/apix/x").forEach { uri ->
            val body = errorDispatch(uri, 400)
            body.keys.shouldContainAll("timestamp", "path")
            body["status"] shouldBe 400
        }
    }

    @Test
    fun `the context path is stripped before matching`() {
        errorDispatch("/ctx/api/x", 400, contextPath = "/ctx") shouldBe mapOf("message" to "Bad request")
    }
}
