package expo.modules.nurezan

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import android.widget.RemoteViews
import androidx.annotation.RequiresApi
import java.time.Duration
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Ana ekran widget'ları: sıradaki vakte geri sayım ve günün vakitleri. Vakit girince kendiliğinden yenilenir. */
@RequiresApi(26) object Widgetlar {
    private const val YENILE = "expo.modules.nurezan.WIDGET"
    private val SATIR = mapOf("fajr" to intArrayOf(R.id.r_fajr, R.id.t_fajr), "sunrise" to intArrayOf(R.id.r_sunrise, R.id.t_sunrise), "dhuhr" to intArrayOf(R.id.r_dhuhr, R.id.t_dhuhr),
        "asr" to intArrayOf(R.id.r_asr, R.id.t_asr), "maghrib" to intArrayOf(R.id.r_maghrib, R.id.t_maghrib), "isha" to intArrayOf(R.id.r_isha, R.id.t_isha))
    private fun ciz(c: Context, a: Ayar, buyuk: Boolean): RemoteViews {
        val v = RemoteViews(c.packageName, if (buyuk) R.layout.nur_widget_buyuk else R.layout.nur_widget_kucuk); val an = ZonedDateTime.now(a.tz); val (k, t) = Takvim.sonraki(a, an)
        v.setChronometer(R.id.w_sayac, SystemClock.elapsedRealtime() + Duration.between(an, t).toMillis().coerceAtLeast(0), null, true); v.setChronometerCountDown(R.id.w_sayac, true)
        v.setTextViewText(R.id.w_sonraki, "${Takvim.AD[k]} ${Takvim.saat(t)}"); v.setTextViewText(R.id.w_yer, a.yer)
        if (buyuk) {
            v.setTextViewText(R.id.w_tarih, an.format(DateTimeFormatter.ofPattern("d MMMM, EEEE", Locale("tr", "TR")))); val g = Takvim.gun(a, an.toLocalDate()); val simdi = Takvim.simdiki(a, an)
            for ((ad, id) in SATIR) { v.setTextViewText(id[1], Takvim.saat(g.getValue(ad))); v.setInt(id[0], "setBackgroundResource", if (ad == simdi) R.drawable.nur_widget_secili else 0) }
        }
        v.setOnClickPendingIntent(R.id.w_kok, Bildirim.ac(c, 7)); return v
    }
    fun yenile(c: Context) {
        val a = Depo.oku(c) ?: return; val m = AppWidgetManager.getInstance(c) ?: return
        val b = m.getAppWidgetIds(ComponentName(c, BuyukWidget::class.java)); val k = m.getAppWidgetIds(ComponentName(c, KucukWidget::class.java)); if (b.isEmpty() && k.isEmpty()) return
        runCatching { if (b.isNotEmpty()) m.updateAppWidget(b, ciz(c, a, true)); if (k.isNotEmpty()) m.updateAppWidget(k, ciz(c, a, false)) }
        val an = ZonedDateTime.now(a.tz); val t = minOf(Takvim.sonraki(a, an).second, an.toLocalDate().plusDays(1).atStartOfDay(a.tz)).toInstant().toEpochMilli() + 1500
        val p = PendingIntent.getBroadcast(c, 78, Intent(c, BuyukWidget::class.java).setAction(YENILE), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE); val am = c.getSystemService(AlarmManager::class.java)
        runCatching { if (Kurucu.kesin(c)) am.setExact(AlarmManager.RTC, t, p) else am.set(AlarmManager.RTC, t, p) }
    }
    fun ekle(c: Context, buyuk: Boolean): Boolean = AppWidgetManager.getInstance(c).let { it.isRequestPinAppWidgetSupported && runCatching { it.requestPinAppWidget(ComponentName(c, if (buyuk) BuyukWidget::class.java else KucukWidget::class.java), null, null) }.getOrDefault(false) }
}
open class VakitWidget : AppWidgetProvider() {
    override fun onReceive(c: Context, i: Intent) { super.onReceive(c, i); if (desteklenir) Widgetlar.yenile(c) }
}
class BuyukWidget : VakitWidget()
class KucukWidget : VakitWidget()
