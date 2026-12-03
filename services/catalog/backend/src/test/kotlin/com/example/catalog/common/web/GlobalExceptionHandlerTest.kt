package com.example.catalog.common.web

import com.example.catalog.common.model.DatabaseException
import com.example.catalog.common.model.DomainError
import com.example.catalog.common.model.NotFoundException
import com.example.catalog.common.model.UnexpectedException
import com.example.catalog.common.model.ValidationException
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import io.kotest.matchers.string.shouldNotContain
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension

@ExtendWith(OutputCaptureExtension::class)
class GlobalExceptionHandlerTest {
    private val handler = GlobalExceptionHandler()

    @Test
    fun `client errors keep their message, server errors hide it`() {
        handler.handleNotFound(NotFoundException("order 7")).let {
            it.statusCode.value() shouldBe 404
            it.body shouldBe ErrorResponse("order 7")
        }
        handler.handleValidation(ValidationException("email is required")).let {
            it.statusCode.value() shouldBe 400
            it.body shouldBe ErrorResponse("email is required")
        }
        handler.handleDatabase(DatabaseException("password authentication failed")).let {
            it.statusCode.value() shouldBe 500
            it.body shouldBe ErrorResponse("Internal error")
        }
        handler.handleUnexpected(UnexpectedException("NPE in OrderService")).let {
            it.statusCode.value() shouldBe 500
            it.body shouldBe ErrorResponse("Internal error")
        }
    }

    @Test
    fun `a 5xx domain error logs its cause but returns only the generic body (AC-2-9)`(output: CapturedOutput) {
        val database = DomainError.DatabaseError("db failure", IllegalStateException("relation products missing"))
        val unexpected = DomainError.UnexpectedError("boom", IllegalArgumentException("npe in the repository"))

        database.toResponse().let {
            it.statusCode.value() shouldBe 500
            it.body shouldBe ErrorResponse("Internal error")
        }
        unexpected.toResponse().let {
            it.statusCode.value() shouldBe 500
            it.body shouldBe ErrorResponse("Internal error")
        }

        output.out shouldContain "relation products missing"
        output.out shouldContain "npe in the repository"
    }

    @Test
    fun `a 4xx domain error is not logged as an error`(output: CapturedOutput) {
        DomainError.ValidationError("prefix is required").toResponse().statusCode.value() shouldBe 400
        DomainError.NotFoundError("nope").toResponse().statusCode.value() shouldBe 404

        output.out shouldNotContain "prefix is required"
        output.out shouldNotContain "nope"
    }

    @Test
    fun `a domain error maps to the status its kind means`() {
        DomainError.NotFoundError("x").toResponse().statusCode.value() shouldBe 404
        DomainError.ValidationError("x").toResponse().statusCode.value() shouldBe 400
        DomainError.StateError("x").toResponse().statusCode.value() shouldBe 409
        DomainError.DatabaseError("x").toResponse().body shouldBe ErrorResponse("Internal error")
        DomainError.UnexpectedError("x").toResponse().statusCode.value() shouldBe 500
    }
}
