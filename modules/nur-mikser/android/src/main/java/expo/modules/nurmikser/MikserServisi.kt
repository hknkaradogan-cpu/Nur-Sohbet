package expo.modules.nurmikser

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/** Ekran kapalıyken de yayın sürsün diye ön planda duran servis. Bağlanma gerektirmez. */
class MikserServisi : Service() {
  private var uyanik: PowerManager.WakeLock? = null
  private var ag: WifiManager.WifiLock? = null
  override fun onBind(intent: Intent?): IBinder? = null
  override fun onCreate() {
    super.onCreate(); sinif = this
    uyanik = (getSystemService(POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nur:yayin").apply { setReferenceCounted(false); acquire(6 * 3600 * 1000L) }
    @Suppress("DEPRECATION")
    try { ag = (applicationContext.getSystemService(WIFI_SERVICE) as WifiManager).createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "nur:yayin").apply { setReferenceCounted(false); acquire() } } catch (_: Exception) {}
  }
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == SESSIZ) Motor.acilSessiz()
    one(Motor.konus || Motor.ortam.acik) // Android, başlatılan her ön plan servisinin hemen bildirim göstermesini ister
    if (!Motor.calisiyor) { ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE); stopSelf() }
    return START_NOT_STICKY
  }
  private fun one(mik: Boolean) {
    val izin = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    val muzik = if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK else 0; val ikisi = if (Build.VERSION.SDK_INT >= 30 && izin && mik) muzik or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else muzik
    try { ServiceCompat.startForeground(this, NO, bildirim(), ikisi) } catch (e: Exception) { try { ServiceCompat.startForeground(this, NO, bildirim(), muzik) } catch (_: Exception) {} }
  }
  private fun bildirim(): Notification {
    val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(KANAL) == null) nm.createNotificationChannel(NotificationChannel(KANAL, "Canlı yayın", NotificationManager.IMPORTANCE_LOW).apply { setSound(null, null); setShowBadge(false) })
    val ac = packageManager.getLaunchIntentForPackage(packageName)?.let { PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) }
    val b = NotificationCompat.Builder(this, KANAL).setSmallIcon(R.drawable.nur_mikser_ikon).setContentTitle(Motor.baslik).setContentText(if (Motor.konus) "Mikrofonun açık, sesin yayında" else "Mikrofon kapalı").setOngoing(true).setSilent(true).setContentIntent(ac).setCategory(NotificationCompat.CATEGORY_SERVICE)
    if (Motor.konus || Motor.ortam.acik) b.addAction(0, "Mikrofonu kapat", PendingIntent.getService(this, 1, Intent(this, MikserServisi::class.java).setAction(SESSIZ), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
    return b.build()
  }
  override fun onTaskRemoved(rootIntent: Intent?) { Motor.durdur(); super.onTaskRemoved(rootIntent) }
  override fun onDestroy() { sinif = null; try { uyanik?.release() } catch (_: Exception) {}; try { ag?.release() } catch (_: Exception) {}; super.onDestroy() }

  companion object {
    private const val NO = 7311; private const val KANAL = "nur-yayin"; private const val SESSIZ = "nur.SESSIZ"
    @Volatile private var sinif: MikserServisi? = null
    fun baslat(c: Context) { try { ContextCompat.startForegroundService(c, Intent(c, MikserServisi::class.java)) } catch (e: Exception) { Motor.bildir("hata", mapOf("nerede" to "servis", "mesaj" to e.message)) } }
    /** Bildirimi ve servis türünü yeniler. Mikrofon açılırken servis mikrofon türüne geçer. */
    fun tazele(c: Context, mik: Boolean = false) { val s = sinif; if (s != null) s.one(mik || Motor.konus || Motor.ortam.acik) else if (Motor.calisiyor) baslat(c) }
    fun durdur(c: Context) { sinif?.let { ServiceCompat.stopForeground(it, ServiceCompat.STOP_FOREGROUND_REMOVE); it.stopSelf() } ?: c.stopService(Intent(c, MikserServisi::class.java)) }
  }
}
