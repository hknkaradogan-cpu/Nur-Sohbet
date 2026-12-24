package expo.modules.nurezan

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.RingtoneManager
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.core.app.NotificationCompat
import java.time.Instant
import java.time.ZonedDateTime

val desteklenir get() = Build.VERSION.SDK_INT >= 26 // java.time ve bildirim kanalları

object Bildirim {
    const val EZAN = "ezan"; const val SES = "vakit_sesli"; const val TITRE = "vakit_titresim"; const val SESSIZ = "vakit_sessiz"
    @RequiresApi(26) fun kanallar(c: Context) {
        val nm = c.getSystemService(NotificationManager::class.java)
        fun k(id: String, ad: String, onem: Int, f: NotificationChannel.() -> Unit) = nm.createNotificationChannel(NotificationChannel(id, ad, onem).apply(f))
        k(EZAN, "Ezan", NotificationManager.IMPORTANCE_HIGH) { setSound(null, null); enableVibration(false); lockscreenVisibility = Notification.VISIBILITY_PUBLIC; description = "Vakit girince çalan ezan" }
        k(SES, "Vakit bildirimi", NotificationManager.IMPORTANCE_HIGH) { setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build()) }
        k(TITRE, "Vakit titreşimi", NotificationManager.IMPORTANCE_HIGH) { setSound(null, null); enableVibration(true); vibrationPattern = longArrayOf(0, 600, 300, 600, 300, 600) }
        k(SESSIZ, "Sessiz vakit bildirimi", NotificationManager.IMPORTANCE_DEFAULT) { setSound(null, null); enableVibration(false) }
    }
    fun simge(c: Context) = c.resources.getIdentifier("notification_icon", "drawable", c.packageName).takeIf { it != 0 } ?: c.applicationInfo.icon
    fun ac(c: Context, kod: Int): PendingIntent = PendingIntent.getActivity(c, kod, c.packageManager.getLaunchIntentForPackage(c.packageName) ?: Intent(), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    @RequiresApi(26) fun goster(c: Context, kanal: String, id: Int, baslik: String, metin: String) {
        kanallar(c)
        runCatching { c.getSystemService(NotificationManager::class.java).notify(id, NotificationCompat.Builder(c, kanal).setSmallIcon(simge(c)).setColor(0xFFDCB35A.toInt()).setContentTitle(baslik).setContentText(metin)
            .setContentIntent(ac(c, 1)).setAutoCancel(true).setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(NotificationCompat.CATEGORY_REMINDER).build()) }
    }
}

/** Önümüzdeki üç günün vakitlerini telefonun alarm düzenine kurar. Her alarm çaldığında, açılışta ve ayar değişince yenilenir. */
@RequiresApi(26) object Kurucu {
    const val EYLEM = "expo.modules.nurezan.VAKIT"; private const val YUVA = 40
    data class Olay(val an: ZonedDateTime, val vakit: String, val once: Int)
    fun kesin(c: Context) = Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()
    fun olaylar(a: Ayar, simdi: ZonedDateTime = ZonedDateTime.now(a.tz)): List<Olay> = (0L..2L).flatMap { i ->
        val g = Takvim.gun(a, simdi.toLocalDate().plusDays(i))
        a.vakitler.flatMap { (k, v) -> val t = g[k] ?: return@flatMap emptyList(); listOfNotNull(Olay(t, k, 0).takeIf { v.mod != Mod.KAPALI }, Olay(t.minusMinutes(v.once.toLong()), k, v.once).takeIf { v.once > 0 }) }
    }.filter { it.an.isAfter(simdi) }.sortedBy { it.an }.take(YUVA)

    private fun niyet(c: Context) = Intent(c, AlarmAlici::class.java).setAction(EYLEM)
    private fun alarm(c: Context, an: Long, p: PendingIntent, saat: Boolean) {
        val am = c.getSystemService(AlarmManager::class.java)
        try {
            if (!kesin(c)) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, an, p)
            else if (saat) am.setAlarmClock(AlarmManager.AlarmClockInfo(an, Bildirim.ac(c, 9)), p) else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, an, p)
        } catch (_: SecurityException) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, an, p) }
    }
    fun kur(c: Context) {
        val am = c.getSystemService(AlarmManager::class.java)
        for (i in 0 until YUVA) PendingIntent.getBroadcast(c, 1000 + i, niyet(c), PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE)?.let { am.cancel(it); it.cancel() }
        val a = Depo.oku(c) ?: return; val l = olaylar(a)
        l.forEachIndexed { i, o ->
            val an = o.an.toInstant().toEpochMilli()
            alarm(c, an, PendingIntent.getBroadcast(c, 1000 + i, niyet(c).putExtra("vakit", o.vakit).putExtra("once", o.once).putExtra("an", an), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE), o.once == 0 && a.vakitler[o.vakit]?.mod.let { it == Mod.TAM || it == Mod.KISA })
        }
        Depo.planYaz(c, l.joinToString("\n") { "${it.an.toInstant().toEpochMilli()} ${it.vakit} ${it.once}" })
        Widgetlar.yenile(c)
    }
    /** Kullanıcı ayarlarının çalıştığını kilitli ekranda sınayabilsin. */
    fun dene(c: Context, saniye: Int) { val an = System.currentTimeMillis() + saniye * 1000L; alarm(c, an, PendingIntent.getBroadcast(c, 999, niyet(c).putExtra("vakit", "dene").putExtra("an", an), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE), true) }
}

class AlarmAlici : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (!desteklenir || i.action != Kurucu.EYLEM) return
        val vakit = i.getStringExtra("vakit") ?: return; val once = i.getIntExtra("once", 0); val an = i.getLongExtra("an", 0); val a = Depo.oku(c)
        if (vakit == "dene") { ezan(c, "Deneme ezanı", true, a?.ozelSes, "Ezan bu telefonda çalışıyor."); return }
        if (a == null) return
        if (System.currentTimeMillis() - an < 15 * 60_000 && Depo.ilk(c, "$vakit-$once-$an")) {
            val saat = Takvim.saat(Instant.ofEpochMilli(an).atZone(a.tz)); val ad = Takvim.AD.getValue(vakit); val no = 300 + Takvim.SIRA.indexOf(vakit)
            if (once > 0) Bildirim.goster(c, Bildirim.SES, no + 20, "$ad vaktine $once dakika", "${a.yer} · ${Takvim.saat(Instant.ofEpochMilli(an + once * 60_000L).atZone(a.tz))}")
            else when (a.vakitler[vakit]?.mod) {
                Mod.TAM, Mod.KISA -> ezan(c, Takvim.EZAN.getValue(vakit), a.vakitler[vakit]?.mod == Mod.KISA, a.ozelSes, "${a.yer} · $saat")
                Mod.SES -> Bildirim.goster(c, Bildirim.SES, no, "$ad vakti girdi", "${a.yer} · $saat")
                Mod.TITRE -> Bildirim.goster(c, Bildirim.TITRE, no, "$ad vakti girdi", "${a.yer} · $saat")
                Mod.SESSIZ -> Bildirim.goster(c, Bildirim.SESSIZ, no, "$ad vakti girdi", "${a.yer} · $saat")
                else -> Unit
            }
        }
        Kurucu.kur(c)
    }
    private fun ezan(c: Context, baslik: String, kisa: Boolean, ozel: String?, metin: String) {
        // Telefon görüşmesi sırasında ezan sesi verilmez, yalnızca titreşimli bildirim düşer.
        val m = c.getSystemService(AudioManager::class.java).mode
        if (m == AudioManager.MODE_IN_CALL || m == AudioManager.MODE_IN_COMMUNICATION) { Bildirim.goster(c, Bildirim.TITRE, 330, baslik, metin); return }
        runCatching { EzanServisi.basla(c, baslik, metin, kisa, ozel) }.onFailure { Bildirim.goster(c, Bildirim.SES, 330, baslik, metin) }
    }
}

/** Telefon açılınca, saat ya da saat dilimi değişince ve uygulama güncellenince alarmları yeniden kurar. */
class AcilisAlici : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) { if (desteklenir) runCatching { Kurucu.kur(c) } } }
