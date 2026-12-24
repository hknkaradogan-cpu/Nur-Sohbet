package expo.modules.nurezan

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import androidx.annotation.RequiresApi
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/** Ezanı ekran ve uygulama kapalıyken de çalar. Alarm sesi düzeyini kullanır; çalan radyo ya da tilavet bu sırada susar, bitince sürer. */
@RequiresApi(26) class EzanServisi : Service() {
    private var mp: MediaPlayer? = null; private var odak: AudioFocusRequest? = null
    companion object {
        const val DUR = "expo.modules.nurezan.DUR"
        fun basla(c: Context, baslik: String, metin: String, kisa: Boolean, ozel: String?) =
            ContextCompat.startForegroundService(c, Intent(c, EzanServisi::class.java).putExtra("baslik", baslik).putExtra("metin", metin).putExtra("kisa", kisa).putExtra("ozel", ozel))
        fun dur(c: Context) = c.stopService(Intent(c, EzanServisi::class.java))
    }
    override fun onBind(i: Intent?): IBinder? = null
    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        if (i == null || i.action == DUR) { stopSelf(); return START_NOT_STICKY }
        Bildirim.kanallar(this)
        ServiceCompat.startForeground(this, 77, bildirim(i.getStringExtra("baslik") ?: "Ezan", i.getStringExtra("metin") ?: ""), if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK else 0)
        cal(i.getStringExtra("ozel")?.takeIf { !i.getBooleanExtra("kisa", false) }, i.getBooleanExtra("kisa", false)); return START_NOT_STICKY
    }
    private fun cal(ozel: String?, kisa: Boolean) {
        birak()
        val nitelik = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build()
        val am = getSystemService(AudioManager::class.java)
        odak = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT).setAudioAttributes(nitelik).setOnAudioFocusChangeListener { if (it == AudioManager.AUDIOFOCUS_LOSS || it == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) stopSelf() }.build().also { am.requestAudioFocus(it) }
        val kaynak = ozel?.let(Uri::parse) ?: Uri.parse("android.resource://$packageName/${if (kisa) R.raw.ezan_kisa else R.raw.ezan_klasik}")
        Log.i("NurEzan", "caliyor: ${if (ozel != null) "ozel" else if (kisa) "kisa" else "klasik"}")
        val hata = { if (ozel != null) cal(null, kisa) else stopSelf() } // seçilen dosya açılamazsa uygulamadaki ezan çalar
        try {
            mp = MediaPlayer().apply {
                setAudioAttributes(nitelik); setWakeMode(this@EzanServisi, PowerManager.PARTIAL_WAKE_LOCK); setDataSource(this@EzanServisi, kaynak)
                setOnPreparedListener { it.start() }; setOnCompletionListener { stopSelf() }; setOnErrorListener { _, w, e -> Log.w("NurEzan", "hata $w $e"); hata(); true }; prepareAsync()
            }
        } catch (e: Exception) { Log.w("NurEzan", "acilamadi", e); hata() }
    }
    private fun bildirim(baslik: String, metin: String): Notification {
        val dur = PendingIntent.getService(this, 2, Intent(this, EzanServisi::class.java).setAction(DUR), PendingIntent.FLAG_IMMUTABLE)
        return NotificationCompat.Builder(this, Bildirim.EZAN).setSmallIcon(Bildirim.simge(this)).setColor(0xFFDCB35A.toInt()).setContentTitle(baslik).setContentText(metin).setOngoing(true)
            .setContentIntent(Bildirim.ac(this, 3)).setDeleteIntent(dur).addAction(0, "Durdur", dur).setCategory(NotificationCompat.CATEGORY_ALARM).setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE).build()
    }
    private fun birak() { mp?.release(); mp = null; odak?.let { getSystemService(AudioManager::class.java).abandonAudioFocusRequest(it) }; odak = null }
    override fun onDestroy() { birak(); super.onDestroy() }
}
