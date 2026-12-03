package com.example.catalog

import io.kotest.matchers.shouldBe
import org.junit.jupiter.api.Test
import org.springframework.modulith.core.ApplicationModules
import org.springframework.modulith.docs.Documenter

class ModularityTest {
    private val modules = ApplicationModules.of(CatalogApplication::class.java)

    @Test
    fun `modules should not have illegal dependencies`() {
        modules.verify()
    }

    // A module declaration in src/main/java only takes effect if that directory is compiled.
    // Without this assertion a package-info.java that silently does nothing looks exactly
    // like one that works (specs/20261203-product-name-prefix-search plan, R4).
    @Test
    fun `common and dal are declared open modules`() {
        listOf("common", "dal").forEach { name ->
            val module = modules.getModuleByName(name)
            module.isPresent shouldBe true
            module.get().isOpen shouldBe true
        }
    }

    @Test
    fun `should write module documentation`() {
        Documenter(modules).writeDocumentation()
    }
}
