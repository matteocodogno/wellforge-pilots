package com.example.catalog.common.web

import jakarta.servlet.RequestDispatcher
import org.springframework.boot.web.error.ErrorAttributeOptions
import org.springframework.boot.webmvc.error.DefaultErrorAttributes
import org.springframework.stereotype.Component
import org.springframework.web.context.request.RequestAttributes
import org.springframework.web.context.request.WebRequest

/**
 * Shapes the body of a rejection the container makes before any controller runs (e.g. Tomcat
 * refusing a malformed `%` sequence in a query string): under the `/api` path a 400 is exactly
 * `{"message":"Bad request"}`, the same `{message}` shape every other API error uses. The text is
 * fixed on purpose: no exception message, query string or path is echoed. Everything else
 * (other statuses, other paths) keeps Spring Boot's default attributes.
 */
@Component
class ApiErrorAttributes : DefaultErrorAttributes() {
    override fun getErrorAttributes(
        webRequest: WebRequest,
        options: ErrorAttributeOptions,
    ): MutableMap<String, Any?> {
        val status = webRequest.getAttribute(RequestDispatcher.ERROR_STATUS_CODE, RequestAttributes.SCOPE_REQUEST)
        val uri = webRequest.getAttribute(RequestDispatcher.ERROR_REQUEST_URI, RequestAttributes.SCOPE_REQUEST) as? String
        return if (status == HTTP_BAD_REQUEST && uri != null && isApiPath(uri.removePrefix(webRequest.contextPath))) {
            mutableMapOf("message" to BAD_REQUEST_MESSAGE)
        } else {
            super.getErrorAttributes(webRequest, options)
        }
    }

    private fun isApiPath(path: String): Boolean = path == API_ROOT || path.startsWith("$API_ROOT/")

    private companion object {
        const val HTTP_BAD_REQUEST = 400
        const val API_ROOT = "/api"
        const val BAD_REQUEST_MESSAGE = "Bad request"
    }
}
