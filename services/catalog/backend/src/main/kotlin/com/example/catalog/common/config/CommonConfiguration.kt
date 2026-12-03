package com.example.catalog.common.config

import org.jooq.conf.RenderNameCase
import org.jooq.conf.Settings
import org.springframework.boot.jooq.autoconfigure.DefaultConfigurationCustomizer
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration

/**
 * jOOQ rendering settings shared by the application and by tests that render SQL.
 *
 * The generated classes come from the H2 mirror of the schema, where unquoted identifiers are
 * upper-cased, so they name tables and columns as `"PRODUCTS"."NAME"`. Postgres folds unquoted
 * identifiers to lower case, so the real tables are `products.name`. Rendering names in lower
 * case makes the same generated classes address both.
 */
fun Settings.withCatalogDefaults(): Settings = withRenderNameCase(RenderNameCase.LOWER)

// No @ApplicationModule here — that annotation lives in package-info.java.
@Configuration
class CommonConfiguration {
    /** Applies [withCatalogDefaults] to the DSLContext that Spring Boot auto-configures. */
    @Bean
    fun catalogJooqSettingsCustomizer(): DefaultConfigurationCustomizer =
        DefaultConfigurationCustomizer { configuration -> configuration.set(configuration.settings().withCatalogDefaults()) }
}
