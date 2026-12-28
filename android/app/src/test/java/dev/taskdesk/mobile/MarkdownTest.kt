package dev.taskdesk.mobile

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.style.TextDecoration
import dev.taskdesk.mobile.ui.Md
import dev.taskdesk.mobile.ui.MdBlock
import org.junit.Assert.assertEquals
import org.junit.Test
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

class MarkdownTest {
    @Test
    fun inlineServerPathAndWebLinks() {
        val text = Md.inline("[Preview](/home/demo/My%20Page.html) or [Docs](https://example.com/docs)", Color.Blue)
        assertEquals("Preview or Docs", text.text)
        assertEquals(
            listOf(Triple("/home/demo/My%20Page.html", 0, 7), Triple("https://example.com/docs", 11, 15)),
            text.getLinkAnnotations(0, text.length).map { Triple((it.item as LinkAnnotation.Url).url, it.start, it.end) },
        )
    }

    @Test
    fun inlineUnsupportedDestinationsStayPlainText() {
        val source = "[Network path](//example.com/page) or [Relative path](page.html)"
        val text = Md.inline(source, Color.Blue)
        assertEquals(source, text.text)
        assertEquals(emptyList<Any>(), text.getLinkAnnotations(0, text.length))
    }

    /** Only ~~two tildes~~ cross text out (web/strike.test.ts, the iPhone's AttachmentsTests): a range with one ~ stays. */
    @Test
    fun strikethroughNeedsTwoTildes() {
        fun struck(s: String) = Md.inline(s, Color.Blue).let { a -> a.spanStyles.filter { it.item.textDecoration == TextDecoration.LineThrough }.map { a.text.substring(it.start, it.end) } }
        assertEquals("It takes 3~5 days and costs 10~20 dollars.", Md.inline("It takes 3~5 days and costs 10~20 dollars.", Color.Blue).text)
        assertEquals(emptyList<String>(), struck("It takes 3~5 days and costs 10~20 dollars."))
        assertEquals("PATH=~/bin:~/go/bin", Md.inline("PATH=~/bin:~/go/bin", Color.Blue).text)
        assertEquals("3~5 4 days", Md.inline("~~3~5~~ 4 days", Color.Blue).text)
        assertEquals(listOf("3~5"), struck("~~3~5~~ 4 days"))
        assertEquals(listOf("wrong"), struck("Was ~~wrong~~ right"))
    }

    @Test
    fun blocks() {
        val b = Md.blocks("Hello **there**\nsecond line\n\n```ts\nconst a = 1;\n```\nafter")
        assertEquals(listOf(MdBlock.Text("Hello **there**\nsecond line"), MdBlock.Code("const a = 1;"), MdBlock.Text("after")), b)
    }

    /** web/urlfind.cases.json, the cases web/urlfind-md.test.ts and the iPhone's AttachmentsTests run: a bare link ends
     *  at punctuation outside ASCII and at its last ASCII signs; the text after it stays text. */
    @Test
    fun bareLinksEndAsOnTheWeb() {
        val text = javaClass.classLoader!!.getResource("urlfind.cases.json")!!.readText()
        val cases = kotlinx.serialization.json.Json.parseToJsonElement(text).jsonObject["cases"]!!.jsonArray
        org.junit.Assert.assertTrue(cases.size >= 8)
        for (c in cases) {
            val o = c.jsonObject
            val name = o["name"]!!.jsonPrimitive.content
            val md = o["md"]!!.jsonPrimitive.content
            val link = o["link"]!!.jsonPrimitive.content
            val a = Md.inline(md, Color.Blue)
            assertEquals(name, md, a.text)
            val linked = a.getLinkAnnotations(0, a.length).map { a.text.substring(it.start, it.end) }
            // A mail address stays text here, as on the iPhone.
            assertEquals(name, if (md.contains("https://", ignoreCase = true) || md.contains("www.")) listOf(link) else emptyList<String>(), linked)
        }
        val www = Md.inline("见 www.example.com」", Color.Blue)
        assertEquals("http://www.example.com", (www.getLinkAnnotations(0, www.length).single().item as LinkAnnotation.Url).url)
        for (plain in listOf("Use https:// or http://", "the www. prefix", "https://_x.com"))
            assertEquals(plain, emptyList<Any>(), Md.inline(plain, Color.Blue).let { it.getLinkAnnotations(0, it.length) })
        val bold = Md.inline("https://example.com，**明天**", Color.Blue)
        assertEquals("https://example.com，明天", bold.text)
    }
}

/** Every case of web/copyline.cases.json (made for web/copyline.ts; web/copyline.test.ts and the iPhone run them too). */
class CopyLineTest {
    @Test
    fun everyCase() {
        val text = javaClass.classLoader!!.getResource("copyline.cases.json")!!.readText()
        val cases = kotlinx.serialization.json.Json.parseToJsonElement(text).jsonObject["cases"]!!.jsonArray
        org.junit.Assert.assertTrue(cases.size > 5)
        for (c in cases) {
            val o = c.jsonObject
            val code = o["code"]?.jsonPrimitive?.contentOrNull
            val got = Md.copyLine(o["src"]!!.jsonPrimitive.content)
            val name = o["name"]!!.jsonPrimitive.content
            if (code == null) org.junit.Assert.assertNull(name, got)
            else assertEquals(name, dev.taskdesk.mobile.ui.CopyLine(code, o["note"]?.jsonPrimitive?.contentOrNull ?: ""), got)
        }
    }

    @Test
    fun listItemsKeepTheirMarker() {
        assertEquals("2." to dev.taskdesk.mobile.ui.CopyLine("/help", "pick it"), Md.copyLineOf("2. `/help` (pick it)"))
        assertEquals("•" to dev.taskdesk.mobile.ui.CopyLine("npm test", ""), Md.copyLineOf("- `npm test`"))
        assertEquals(null, Md.copyLineOf("Run `npm test`"))
    }
}
