package com.example.catalog.products.dal

import com.example.catalog.common.config.withCatalogDefaults
import com.example.catalog.common.model.DomainError
import com.example.catalog.common.model.Result
import com.example.catalog.products.api.dto.ProductSummary
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import io.kotest.matchers.types.shouldBeInstanceOf
import org.jooq.SQLDialect
import org.jooq.conf.Settings
import org.jooq.impl.DSL
import org.jooq.tools.jdbc.MockConnection
import org.jooq.tools.jdbc.MockDataProvider
import org.jooq.tools.jdbc.MockExecuteContext
import org.jooq.tools.jdbc.MockResult
import org.junit.jupiter.api.Test
import java.sql.SQLException

/**
 * BU3: renders the repository's SQL against a jOOQ mock connection (POSTGRES dialect) and checks
 * its shape. The semantics (case folding, ordering, escaping on a real database) are proven by
 * ProductSearchIT; this pins the rendering: both sides folded through the ICU upper(), the C
 * collation on the key, LIKE ... ESCAPE, the order key, and that every user value is bound.
 */
class ProductRepositoryTest {
    private class Recorder(private val rows: (MockExecuteContext) -> Array<MockResult>) : MockDataProvider {
        val sql = mutableListOf<String>()
        val bindings = mutableListOf<List<Any?>>()

        override fun execute(ctx: MockExecuteContext): Array<MockResult> {
            sql += ctx.sql()
            bindings += ctx.bindings().toList()
            return rows(ctx)
        }
    }

    private fun repository(provider: MockDataProvider) =
        ProductRepository(DSL.using(MockConnection(provider), SQLDialect.POSTGRES, Settings().withCatalogDefaults()))

    private fun idNameRows(vararg rows: Pair<Long, String>): (MockExecuteContext) -> Array<MockResult> =
        {
            val create = DSL.using(SQLDialect.POSTGRES)
            val id = DSL.field("id", Long::class.java)
            val name = DSL.field("name", String::class.java)
            val result = create.newResult(id, name)
            rows.forEach { (idValue, nameValue) -> result.add(create.newRecord(id, name).values(idValue, nameValue)) }
            arrayOf(MockResult(rows.size, result))
        }

    private fun countRow(total: Long): (MockExecuteContext) -> Array<MockResult> =
        {
            val create = DSL.using(SQLDialect.POSTGRES)
            val count = DSL.field("count", Long::class.java)
            val result = create.newResult(count)
            result.add(create.newRecord(count).values(total))
            arrayOf(MockResult(1, result))
        }

    private fun String.normalized() = lowercase().replace(Regex("\\s+"), " ")

    @Test
    fun `findByNamePrefix renders the ICU-folded predicate and the key-then-id order (AC-1-3, AC-1-5)`() {
        val recorder = Recorder(idNameRows())
        repository(recorder).findByNamePrefix("app", 20, 40)

        val sql = recorder.sql.single().normalized()
        sql shouldContain """upper("products"."name" collate "und-x-icu") collate "c""""
        sql shouldContain """upper(cast(? as text) collate "und-x-icu") collate "c""""
        sql shouldContain """like"""
        sql shouldContain """|| '%' escape '\'"""
        sql shouldContain """order by upper("products"."name" collate "und-x-icu") collate "c", "products"."id""""
    }

    @Test
    fun `findByNamePrefix binds the escaped prefix, limit and offset and inlines no user value (AC-1-8)`() {
        val recorder = Recorder(idNameRows())
        repository(recorder).findByNamePrefix("100%_\\", 20, 40)

        // jOOQ renders the standard `offset ? rows fetch next ? rows only`, so the binds follow
        // that order: prefix, offset, limit. Numeric binds are compared by value (they may widen).
        recorder.sql.single().normalized() shouldContain "offset ? rows fetch next ? rows only"
        recorder.bindings.single().map { (it as? Number)?.toLong() ?: it } shouldBe listOf("100\\%\\_\\\\", 40L, 20L)
        recorder.sql.single() shouldNotContainText "100"
    }

    @Test
    fun `findByNamePrefix maps rows to ProductSummary in database order`() {
        val recorder = Recorder(idNameRows(2L to "apple pie", 1L to "Apple Watch"))

        val result = repository(recorder).findByNamePrefix("app", 20, 0)

        result shouldBe Result.Success(listOf(ProductSummary(2, "apple pie"), ProductSummary(1, "Apple Watch")))
    }

    @Test
    fun `countByNamePrefix uses the same predicate and returns the count`() {
        val recorder = Recorder(countRow(45))

        val result = repository(recorder).countByNamePrefix("a_")

        result shouldBe Result.Success(45L)
        val sql = recorder.sql.single().normalized()
        sql shouldContain "count(*)"
        sql shouldContain """upper("products"."name" collate "und-x-icu") collate "c""""
        sql shouldContain """|| '%' escape '\'"""
        recorder.bindings.single() shouldBe listOf("a\\_")
    }

    @Test
    fun `a database failure becomes a DatabaseError for both queries (AC-2-9)`() {
        val failing = MockDataProvider { throw SQLException("connection refused") }

        repository(failing).findByNamePrefix("app", 20, 0)
            .shouldBeInstanceOf<Result.Failure>().error.shouldBeInstanceOf<DomainError.DatabaseError>()
        repository(failing).countByNamePrefix("app")
            .shouldBeInstanceOf<Result.Failure>().error.shouldBeInstanceOf<DomainError.DatabaseError>()
    }

    private infix fun String.shouldNotContainText(text: String) {
        contains(text) shouldBe false
    }
}
