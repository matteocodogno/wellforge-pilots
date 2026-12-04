package com.example.catalog.common.web

import com.example.catalog.common.model.DatabaseException
import com.example.catalog.common.model.DomainError
import com.example.catalog.common.model.NotFoundException
import com.example.catalog.common.model.UnexpectedException
import com.example.catalog.common.model.ValidationException
import io.github.oshai.kotlinlogging.KotlinLogging
import java.util.*
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.ControllerAdvice
import org.springframework.web.bind.annotation.ExceptionHandler

private val logger = KotlinLogging.logger {}

data class ErrorResponse(val message: String)

/**
 * Maps a domain error to its HTTP response. Server-side failures (`DatabaseError`,
 * `UnexpectedError`) are logged here, with their cause, before the generic 500 body is returned:
 * the `Result` path never throws, so the `@ExceptionHandler` methods below do not see it, and the
 * cause would otherwise vanish. Logging in this one mapping function means no controller can
 * forget it. The cause goes to the log only, never into the response body.
 */
fun DomainError.toResponse(): ResponseEntity<ErrorResponse> =
    when (this) {
        is DomainError.NotFoundError -> ResponseEntity.status(404).body(ErrorResponse(message))
        is DomainError.ValidationError -> ResponseEntity.status(400).body(ErrorResponse(message))
        is DomainError.StateError -> ResponseEntity.status(409).body(ErrorResponse(message))
        is DomainError.DatabaseError -> internalError("Database error")
        is DomainError.UnexpectedError -> internalError("Unexpected error")
    }

private fun DomainError.internalError(label: String): ResponseEntity<ErrorResponse> {
    logger.error(cause) { "$label: $message" }
    return ResponseEntity.status(500).body(ErrorResponse("Internal error"))
}

@ControllerAdvice
class GlobalExceptionHandler {
    @ExceptionHandler(NotFoundException::class)
    fun handleNotFound(ex: NotFoundException): ResponseEntity<ErrorResponse> =
        ResponseEntity.status(404).body(ErrorResponse(ex.message ?: "Not found"))

    @ExceptionHandler(ValidationException::class)
    fun handleValidation(ex: ValidationException): ResponseEntity<ErrorResponse> =
        ResponseEntity.status(400).body(ErrorResponse(ex.message ?: "Bad request"))

    @ExceptionHandler(DatabaseException::class)
    fun handleDatabase(ex: DatabaseException): ResponseEntity<ErrorResponse> {
        logger.error(ex) { "Database error" }
        return ResponseEntity.status(500).body(ErrorResponse("Internal error"))
    }

    @ExceptionHandler(UnexpectedException::class)
    fun handleUnexpected(ex: UnexpectedException): ResponseEntity<ErrorResponse> {
        logger.error(ex) { "Unexpected error" }
        return ResponseEntity.status(500).body(ErrorResponse("Internal error"))
    }
}
