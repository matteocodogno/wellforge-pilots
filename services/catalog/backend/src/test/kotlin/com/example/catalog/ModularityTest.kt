package com.example.catalog

import org.junit.jupiter.api.Test
import org.springframework.modulith.core.ApplicationModules
import org.springframework.modulith.docs.Documenter

class ModularityTest {
    private val modules = ApplicationModules.of(CatalogApplication::class.java)

    @Test
    fun `modules should not have illegal dependencies`() {
        modules.verify()
    }

    @Test
    fun `should write module documentation`() {
        Documenter(modules).writeDocumentation()
    }
}
