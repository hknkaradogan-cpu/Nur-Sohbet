package expo.modules.nurezan

import android.content.Context
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime

/** Vakit girince ne olsun: tam ezan, kısa ezan, bildirim sesi, titreşim, sessiz bildirim, hiçbir şey. */
enum class Mod { TAM, KISA, SES, TITRE, SESSIZ, KAPALI }
data class VakitAyar(val mod: Mod, val once: Int)
data class Ayar(
    val yer: String, val lat: Double, val lon: Double, val tz: ZoneId, val yontem: String, val asr: String,
    val duzeltme: Map<String, Int>, val vakitler: Map<String, VakitAyar>, val ozelSes: String?,
)

/** Ayarlar uygulamadan (JavaScript) gelir, telefon yeniden başlasa da burada durur. */
object Depo {
    private fun sp(c: Context) = c.getSharedPreferences("nur_ezan", Context.MODE_PRIVATE)
    fun yaz(c: Context, json: String) = sp(c).edit().putString("ayar", json).apply()
    fun oku(c: Context): Ayar? = sp(c).getString("ayar", null)?.let { runCatching { coz(JSONObject(it)) }.getOrNull() }
    private fun coz(o: JSONObject): Ayar {
        val y = o.getJSONObject("yer"); val v = o.getJSONObject("vakitler"); val d = o.optJSONObject("duzeltme") ?: JSONObject()
        return Ayar(
            y.getString("ad"), y.getDouble("lat"), y.getDouble("lon"), runCatching { ZoneId.of(y.getString("tz")) }.getOrDefault(ZoneId.systemDefault()),
            o.optString("yontem", "DIYANET"), o.optString("asr", "STANDARD"), d.keys().asSequence().associateWith { d.optInt(it) },
            v.keys().asSequence().associateWith { k -> v.getJSONObject(k).let { VakitAyar(runCatching { Mod.valueOf(it.getString("mod")) }.getOrDefault(Mod.KAPALI), it.optInt("once")) } },
            o.optString("ozelSes").takeIf { it.isNotEmpty() && it != "null" },
        )
    }
    fun planYaz(c: Context, s: String) = sp(c).edit().putString("plan", s).apply()
    fun plan(c: Context): String = sp(c).getString("plan", "") ?: ""
    /** Aynı vaktin ikinci kez çalmasını engeller. */
    @Synchronized fun ilk(c: Context, anahtar: String): Boolean {
        val eski = sp(c).getStringSet("calinan", emptySet())!!
        if (anahtar in eski) return false
        sp(c).edit().putStringSet("calinan", (if (eski.size > 40) emptySet() else eski) + anahtar).apply()
        return true
    }
}

object Takvim {
    val SIRA = listOf("fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha")
    val AD = mapOf("fajr" to "İmsak", "sunrise" to "Güneş", "dhuhr" to "Öğle", "asr" to "İkindi", "maghrib" to "Akşam", "isha" to "Yatsı")
    val EZAN = mapOf("fajr" to "Sabah ezanı", "dhuhr" to "Öğle ezanı", "asr" to "İkindi ezanı", "maghrib" to "Akşam ezanı", "isha" to "Yatsı ezanı", "sunrise" to "Güneş doğuyor")
    fun gun(a: Ayar, d: LocalDate): Map<String, ZonedDateTime> {
        val tz = a.tz.rules.getOffset(d.atTime(12, 0).atZone(a.tz).toInstant()).totalSeconds / 3600.0
        val m = PrayerCalc.computeMinutes(d.year, d.monthValue, d.dayOfMonth, a.lat, a.lon, tz, PrayerCalc.Opt(a.yontem, a.asr, "ANGLE", 0.0, a.duzeltme))
        return SIRA.associateWith { k -> d.atStartOfDay().plusMinutes(Math.round(m.getValue(k))).atZone(a.tz) }
    }
    fun sonraki(a: Ayar, an: ZonedDateTime): Pair<String, ZonedDateTime> {
        for (i in 0L..1L) { val g = gun(a, an.toLocalDate().plusDays(i)); SIRA.firstOrNull { g.getValue(it).isAfter(an) }?.let { return it to g.getValue(it) } }
        return "fajr" to gun(a, an.toLocalDate().plusDays(1)).getValue("fajr")
    }
    fun simdiki(a: Ayar, an: ZonedDateTime): String = gun(a, an.toLocalDate()).let { g -> SIRA.lastOrNull { !g.getValue(it).isAfter(an) } ?: "isha" }
    fun saat(z: ZonedDateTime) = "%02d:%02d".format(z.hour, z.minute)
}
