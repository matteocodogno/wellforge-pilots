package com.example.catalog.products

import com.example.catalog.AbstractIntegrationTest
import com.example.catalog.dal.jooq.tables.Products.Companion.PRODUCTS
import com.example.catalog.products.dal.ProductRepository
import io.kotest.matchers.shouldBe
import io.kotest.matchers.string.shouldContain
import org.jooq.DSLContext
import org.jooq.ExecuteContext
import org.jooq.SQLDialect
import org.jooq.conf.StatementType
import org.jooq.impl.DSL
import org.jooq.impl.DefaultExecuteListener
import org.jooq.impl.DefaultExecuteListenerProvider
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.web.server.LocalServerPort
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.net.Socket
import java.net.URI
import java.net.URLEncoder
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import javax.sql.DataSource

/**
 * BI1: `GET /api/products/search` end to end over real HTTP, against the Testcontainers Postgres.
 * Requests carry raw, already percent-encoded query strings so Tomcat's own decoding is exercised.
 */
class ProductSearchIT : AbstractIntegrationTest() {
    @LocalServerPort
    private var port: Int = 0

    @Autowired
    private lateinit var dsl: DSLContext

    @Autowired
    private lateinit var dataSource: DataSource

    private val client = HttpClient.newHttpClient()
    private val json = JsonMapper.builder().build()

    private class Reply(val status: Int, val body: JsonNode) {
        val names: List<String> get() = body["items"].elementList().map { it["name"].asString() }
    }

    private companion object {
        fun JsonNode.elementList(): List<JsonNode> = (0 until size()).map { get(it) }
    }

    @BeforeEach
    fun emptyTable() {
        dsl.execute("truncate table products restart identity")
    }

    // ---- helpers ------------------------------------------------------------------------------

    private fun seed(vararg names: String) =
        names.forEach { name -> dsl.insertInto(PRODUCTS).columns(PRODUCTS.NAME).values(name).execute() }

    private fun enc(text: String) = URLEncoder.encode(text, Charsets.UTF_8)

    private fun get(rawQuery: String): Reply {
        val request = HttpRequest.newBuilder(URI.create("http://localhost:$port/api/products/search?$rawQuery")).GET().build()
        val response = client.send(request, HttpResponse.BodyHandlers.ofString())
        return Reply(response.statusCode(), json.readTree(response.body()))
    }

    private fun search(
        prefix: String,
        extra: String = "",
    ) = get("prefix=${enc(prefix)}$extra")

    /** Every 400 is checked here: a JSON object with exactly the key `message`, and nothing that leaks internals (AC-2.8). */
    private fun assertBadRequest(
        reply: Reply,
        message: String,
    ) {
        reply.status shouldBe 400
        reply.body.propertyNames().toList() shouldBe listOf("message")
        reply.body["message"].asString() shouldBe message
        listOf("Exception", "org.", "java.", "SQL", "select", "Select").forEach { reply.body["message"].asString() shouldNotContainText it }
        // A stack frame looks like `at com.example.Foo(`; "at most" in a fixed message is not one.
        Regex("\\bat [\\w.$]+\\(").containsMatchIn(reply.body["message"].asString()) shouldBe false
    }

    private infix fun String.shouldNotContainText(text: String) {
        contains(text) shouldBe false
    }

    // ---- AC-1.1 .. AC-1.5 ----------------------------------------------------------------------

    @Test
    fun `prefix matches names case-insensitively and in order (AC-1-1)`() {
        seed("Apple Watch", "apple pie", "Pineapple")

        search("app").names shouldBe listOf("apple pie", "Apple Watch")
    }

    @Test
    fun `a multi-word prefix matches (AC-1-2)`() {
        seed("Apple Watch", "apple pie")

        get("prefix=Apple+Watch").names shouldBe listOf("Apple Watch")
        get("prefix=apple+watch").names shouldBe listOf("Apple Watch")
    }

    @Test
    fun `letter case of the prefix never changes the result, accents are not folded (AC-1-3)`() {
        seed("Apple", "apple pie", "éclair", "Κοσμος")

        val lists = listOf("APP", "app", "aPp").map { search(it).names }
        lists.distinct().size shouldBe 1
        lists.first() shouldBe listOf("Apple", "apple pie")

        search("ÉCLAIR").names shouldBe listOf("éclair")
        search("éCl").names shouldBe listOf("éclair")
        search("eclair").names shouldBe emptyList()
        // Greek final sigma: a lowercase fold would turn a trailing capital sigma into the final form.
        search("ΚΟΣ").names shouldBe listOf("Κοσμος")
    }

    @Test
    fun `a name that merely contains the prefix does not match (AC-1-4)`() {
        seed("Pineapple", "Apple")

        search("apple").names shouldBe listOf("Apple")
    }

    @Test
    fun `results are ordered by folded name then id, and pages tile the full list (AC-1-5)`() {
        seed("Apple", "apple", "APPLE", "apple pie", "Apricot", "Banana")
        val expected = listOf("Apple", "apple", "APPLE", "apple pie", "Apricot")

        search("ap").names shouldBe expected
        search("ap").names shouldBe expected

        val walked = (0..2).flatMap { page -> search("ap", "&page=$page&size=2").names }
        walked shouldBe expected
    }

    @Test
    fun `ties on the folded name are broken by id ascending (AC-1-5)`() {
        seed("apple", "APPLE", "Apple")

        search("apple").body["items"].elementList().map { it["id"].asLong() } shouldBe listOf(1L, 2L, 3L)
    }

    // ---- AC-1.6, AC-1.7, AC-1.10 ---------------------------------------------------------------

    @Test
    fun `the body has exactly the contract keys and echoes explicit page and size (AC-1-6)`() {
        seed("apple pie", "Apple Watch", "Apple Tree")

        val reply = search("apple", "&page=1&size=2")

        reply.status shouldBe 200
        reply.body.propertyNames().toList() shouldBe listOf("items", "page", "size", "totalElements", "totalPages")
        reply.body["page"].asInt() shouldBe 1
        reply.body["size"].asInt() shouldBe 2
        reply.body["totalElements"].asLong() shouldBe 3
        reply.body["totalPages"].asLong() shouldBe 2
        reply.body["items"].elementList().map { it.propertyNames().toList() }.forEach { it shouldBe listOf("id", "name") }
        reply.names shouldBe listOf("Apple Watch")
    }

    @Test
    fun `no match and an empty table are a 200 with empty items and zero totals (AC-1-7)`() {
        search("zzz").let {
            it.status shouldBe 200
            it.body["items"].size() shouldBe 0
            it.body["totalElements"].asLong() shouldBe 0
            it.body["totalPages"].asLong() shouldBe 0
        }
        seed("apple")
        search("zzz").body["totalElements"].asLong() shouldBe 0
    }

    @Test
    fun `defaults are page 0 and size 20 (AC-1-10)`() {
        seed(*(1..45).map { "apple %02d".format(it) }.toTypedArray())

        val reply = search("apple")

        reply.body["page"].asInt() shouldBe 0
        reply.body["size"].asInt() shouldBe 20
        reply.body["items"].size() shouldBe 20
        reply.body["totalElements"].asLong() shouldBe 45
        reply.body["totalPages"].asLong() shouldBe 3
    }

    // ---- AC-1.8, AC-1.9 ------------------------------------------------------------------------

    @Test
    fun `percent, underscore and backslash are literals, not wildcards (AC-1-8)`() {
        seed("100% Cotton", "100 Cotton", "a_c", "abc", "a\\b", "ab")

        search("100%").names shouldBe listOf("100% Cotton")
        search("a_").names shouldBe listOf("a_c")
        search("a\\").names shouldBe listOf("a\\b")
    }

    @Test
    fun `the prefix is trimmed, inner spacing is significant (AC-1-9)`() {
        seed("Apple Watch")

        get("prefix=%20%20apple%20%20").names shouldBe listOf("Apple Watch")
        get("prefix=apple%20w").names shouldBe listOf("Apple Watch")
        get("prefix=applew").names shouldBe emptyList()
        get("prefix=apple%20%20w").names shouldBe emptyList()
    }

    // ---- AC-2.x --------------------------------------------------------------------------------

    @Test
    fun `a missing or blank prefix is rejected (AC-2-1, AC-2-2)`() {
        assertBadRequest(get("page=0"), "prefix is required")
        assertBadRequest(get("prefix="), "prefix must not be blank")
        assertBadRequest(get("prefix=%20%20%20"), "prefix must not be blank")
        get("prefix=").body.has("items") shouldBe false
    }

    @Test
    fun `the prefix length bound is 100 after trimming (AC-2-3)`() {
        seed("a")

        get("prefix=${"a".repeat(100)}").status shouldBe 200
        get("prefix=%20%20${"a".repeat(100)}%20%20").status shouldBe 200
        get("prefix=a").status shouldBe 200
        assertBadRequest(get("prefix=${"a".repeat(101)}"), "prefix must be at most 100 characters")
    }

    @Test
    fun `size must be an integer between 1 and 100 (AC-2-4)`() {
        get("prefix=a&size=1").status shouldBe 200
        get("prefix=a&size=100").status shouldBe 200
        listOf("0", "-1", "101", "abc", "2.5").forEach {
            assertBadRequest(get("prefix=a&size=$it"), "size must be an integer between 1 and 100")
        }
    }

    @Test
    fun `page must be a non-negative integer (AC-2-5)`() {
        get("prefix=a&page=0").status shouldBe 200
        listOf("-1", "abc").forEach {
            assertBadRequest(get("prefix=a&page=$it"), "page must be a non-negative integer")
        }
    }

    @Test
    fun `the first invalid parameter in prefix, page, size order is named, never a 200 or 500 (AC-2-6)`() {
        assertBadRequest(get("prefix=&size=abc"), "prefix must not be blank")
        assertBadRequest(get("size=abc"), "prefix is required")
        assertBadRequest(get("prefix=ok&page=-1&size=abc"), "page must be a non-negative integer")
        assertBadRequest(get("prefix=ok&page=0&size=abc"), "size must be an integer between 1 and 100")
    }

    @Test
    fun `a page past the end is a 200 with empty items and the real totals (AC-2-7)`() {
        seed(*(1..45).map { "apple %02d".format(it) }.toTypedArray())

        val reply = search("apple", "&size=20&page=3")

        reply.status shouldBe 200
        reply.body["items"].size() shouldBe 0
        reply.body["page"].asInt() shouldBe 3
        reply.body["totalElements"].asLong() shouldBe 45
        reply.body["totalPages"].asLong() shouldBe 3
    }

    @Test
    fun `an enormous page cannot overflow the offset (AC-2-7)`() {
        seed("apple")

        val reply = get("prefix=apple&page=2147483647&size=100")

        reply.status shouldBe 200
        reply.body["items"].size() shouldBe 0
    }

    @Test
    fun `a NUL character in the prefix is a 400, not a 500`() {
        assertBadRequest(get("prefix=app%00le"), "prefix contains an unsupported character")
    }

    @Test
    fun `malformed percent-encoding probe (plan R5, AC-2-8)`() {
        // Tomcat decodes the query string, and a bad %-sequence could be rejected before Spring runs,
        // with a foreign-shaped body. URI.create refuses such a string, so write the request by hand.
        // ApiErrorAttributes (T21, plan amendment A1) makes it exactly {"message":"Bad request"}.
        val (status, body) = rawGet("/api/products/search?prefix=%zz")

        body shouldBe """{"message":"Bad request"}"""
        assertBadRequest(Reply(status, json.readTree(body)), "Bad request")
    }

    private fun rawGet(path: String): Pair<Int, String> =
        Socket("localhost", port).use { socket ->
            socket.getOutputStream().write("GET $path HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n".toByteArray())
            val text = socket.getInputStream().readAllBytes().toString(Charsets.UTF_8)
            val status = text.substringBefore("\r\n").split(" ")[1].toInt()
            status to text.substring(text.indexOf('{').takeIf { it >= 0 } ?: text.length, text.lastIndexOf('}') + 1)
        }

    // ---- AC-3.11 (backend half of the cross-stack fixture) --------------------------------------

    @Test
    fun `the frontend's raw URL for 100% & #+é finds its product (AC-3-11)`() {
        seed("100% & #+é Special", "100 Other")

        // Exactly what the frontend's buildSearchUrl('100% & #+é', 0, 20) produces after the host.
        val reply = get("prefix=100%25+%26+%23%2B%C3%A9&page=0&size=20")

        reply.status shouldBe 200
        reply.names shouldBe listOf("100% & #+é Special")
    }

    // ---- index ---------------------------------------------------------------------------------

    @Test
    fun `the statement the repository renders can use the prefix index (plan R3)`() {
        seed(*(1..45).map { "apple %02d".format(it) }.toTypedArray())
        val statements = mutableListOf<String>()
        val recorder =
            object : DefaultExecuteListener() {
                override fun renderEnd(ctx: ExecuteContext) {
                    ctx.sql()?.let { statements += it }
                }
            }
        // STATIC_STATEMENT renders the bound values inline, which is what Postgres sees in a custom plan.
        val recording =
            dsl
                .configuration()
                .derive()
                .set(DefaultExecuteListenerProvider(recorder))
                .set(dsl.settings().withStatementType(StatementType.STATIC_STATEMENT))
        ProductRepository(DSL.using(recording)).findByNamePrefix("app", 20, 0)
        val search = statements.single { it.contains("limit") || it.contains("fetch next") }

        val plan =
            dataSource.connection.use { connection ->
                connection.createStatement().use { it.execute("set enable_seqscan = off") }
                DSL.using(connection, SQLDialect.POSTGRES).fetch("explain $search").getValues(0, String::class.java).joinToString("\n")
            }

        plan shouldContain "products_name_prefix_idx"
    }
}
