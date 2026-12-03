package com.example.catalog.common.config

import io.kotest.matchers.shouldBe
import io.kotest.matchers.shouldNotBe
import org.junit.jupiter.api.Test
import org.springframework.boot.env.YamlPropertySourceLoader
import org.springframework.core.env.PropertySource
import org.springframework.core.io.ClassPathResource

/**
 * Pins the shipped logging and error-exposure configuration (security review F1, F4).
 *
 * jOOQ's LoggerListener at DEBUG logs executed SQL with bind values inlined, so a user-supplied
 * search prefix reaches the log; that is acceptable on a developer machine and must never be the
 * default. Reads the YAML files directly (no Spring context, no Docker): the default
 * `application.yml` is what every non-`local` run, production included, gets.
 */
class LoggingConfigTest {
    private fun load(name: String): PropertySource<*>? = YamlPropertySourceLoader().load(name, ClassPathResource(name)).firstOrNull()

    @Test
    fun `default configuration does not enable DEBUG for the jOOQ LoggerListener`() {
        val base = load("application.yml")!!

        base.getProperty("logging.level.org.jooq.tools.LoggerListener") shouldNotBe "DEBUG"
        base.getProperty("logging.level.com.example.catalog") shouldBe "INFO"
    }

    @Test
    fun `local profile keeps SQL logging for developers`() {
        val local = load("application-local.yml")!!

        local.getProperty("logging.level.org.jooq.tools.LoggerListener") shouldBe "DEBUG"
        local.getProperty("logging.level.com.example.catalog") shouldBe "DEBUG"
    }

    @Test
    fun `default configuration never exposes error message, stacktrace or binding errors`() {
        val base = load("application.yml")!!

        base.getProperty("server.error.include-message") shouldBe "never"
        base.getProperty("server.error.include-stacktrace") shouldBe "never"
        base.getProperty("server.error.include-binding-errors") shouldBe "never"
    }
}
