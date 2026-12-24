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
import android.graphics.drawable.Icon
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/** Ekran kapalıyken ya da başka uygulama açıkken de yayın sürsün diye ön planda duran servis. Kilit ekranında yayın kartını gösterir. */
class MikserServisi : Service() {
  private var uyanik: PowerManager.WakeLock? = null
  private var ag: WifiManager.WifiLock? = null
  private var oturum: MediaSession? = null
  private var sonTur = -1
  private val nm get() = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
  override fun onBind(intent: Intent?): IBinder? = null
  override fun onCreate() {
    super.onCreate(); sinif = this
    uyanik = (getSystemService(POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nur:yayin").apply { setReferenceCounted(false); acquire(12 * 3600 * 1000L) }
    @Suppress("DEPRECATION")
    try { ag = (applicationContext.getSystemService(WIFI_SERVICE) as WifiManager).createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "nur:yayin").apply { setReferenceCounted(false); acquire() } } catch (_: Exception) {}
    try {
      oturum = MediaSession(this, "nur-yayin").apply {
        setCallback(object : MediaSession.Callback() {
          override fun onPlay() { Motor.oynat(true) }
          override fun onPause() { Motor.oynat(false) }
          override fun onSkipToNext() { Motor.bildir("kumanda", mapOf("ne" to "sonraki")) }
          override fun onSkipToPrevious() { Motor.bildir("kumanda", mapOf("ne" to "onceki")) }
          override fun onCustomAction(action: String, extras: Bundle?) { if (action == SESSIZ) Motor.acilSessiz() }
        }, Handler(Looper.getMainLooper())); isActive = true
      }
    } catch (_: Exception) {}
  }
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == SESSIZ) { Motor.acilSessiz(); return START_NOT_STICKY }
    one(Motor.konus || Motor.k.ortam.acik, true) // Android, başlatılan her ön plan servisinin hemen bildirim göstermesini ister
    if (!Motor.calisiyor) { ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE); stopSelf() }
    return START_NOT_STICKY
  }
  /** Servis türü değiştiyse yeniden bildirir, değişmediyse yalnızca bildirimi tazeler (arkadayken mikrofon hakkı düşmesin). */
  @Synchronized private fun one(mik: Boolean, zorla: Boolean = false): Boolean {
    val izin = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    var t = 0; if (Build.VERSION.SDK_INT >= 29) { t = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK; if (yansima) t = t or ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION }
    val yalin = t; if (Build.VERSION.SDK_INT >= 30 && izin && mik) t = t or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
    durumYaz()
    if (t == sonTur && !zorla) { try { nm.notify(NO, bildirim()) } catch (_: Exception) {}; return true }
    for (x in intArrayOf(t, yalin)) try { ServiceCompat.startForeground(this, NO, bildirim(), x); sonTur = x; return true } catch (_: Exception) {}
    return false
  }
  private fun durumYaz() {
    val o = oturum ?: return; val mik = Motor.konus || Motor.k.ortam.acik
    try {
      o.setMetadata(MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, Motor.parcaAd.ifEmpty { Motor.baslik }).putString(MediaMetadata.METADATA_KEY_ARTIST, yazi()).build())
      // Yayındayken duraklat düğmesi verilmez: kulaklık tuşuna yanlışlıkla basınca yayındaki müzik durmasın
      val gec = PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS
      val b = PlaybackState.Builder().setActions(if (Motor.yayinda) gec else gec or PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE)
        .setState(if (Motor.yayinda || Motor.caliyor) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f)
      if (mik) b.addCustomAction(PlaybackState.CustomAction.Builder(SESSIZ, "Mikrofonu kapat", R.drawable.nur_mikser_ikon).build())
      o.setPlaybackState(b.build())
    } catch (_: Exception) {}
  }
  private fun yazi() = (if (Motor.yayinda) "Yayındasın" else "Hazırlık, yayın kapalı") + if (Motor.konus) ", mikrofonun açık" else ", mikrofon kapalı"
  private fun bildirim(): Notification {
    if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(KANAL) == null) nm.createNotificationChannel(NotificationChannel(KANAL, "Canlı yayın", NotificationManager.IMPORTANCE_LOW).apply { setSound(null, null); setShowBadge(false) })
    val ac = packageManager.getLaunchIntentForPackage(packageName)?.let { PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) }
    val sus = PendingIntent.getService(this, 1, Intent(this, MikserServisi::class.java).setAction(SESSIZ), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE); val mik = Motor.konus || Motor.k.ortam.acik; val o = oturum
    if (Build.VERSION.SDK_INT >= 26 && o != null) {
      val b = Notification.Builder(this, KANAL).setSmallIcon(R.drawable.nur_mikser_ikon).setContentTitle(Motor.baslik).setContentText(yazi()).setOngoing(true).setContentIntent(ac).setCategory(Notification.CATEGORY_SERVICE).setVisibility(Notification.VISIBILITY_PUBLIC)
      if (mik) b.addAction(Notification.Action.Builder(Icon.createWithResource(this, R.drawable.nur_mikser_ikon), "Mikrofonu kapat", sus).build())
      if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
      return b.setStyle(Notification.MediaStyle().setMediaSession(o.sessionToken)).build()
    }
    val b = NotificationCompat.Builder(this, KANAL).setSmallIcon(R.drawable.nur_mikser_ikon).setContentTitle(Motor.baslik).setContentText(yazi()).setOngoing(true).setSilent(true).setContentIntent(ac).setCategory(NotificationCompat.CATEGORY_SERVICE)
    if (mik) b.addAction(0, "Mikrofonu kapat", sus); return b.build()
  }
  override fun onTaskRemoved(rootIntent: Intent?) { Motor.durdur(); super.onTaskRemoved(rootIntent) }
  override fun onDestroy() { sinif = null; yansima = false; try { oturum?.release() } catch (_: Exception) {}; try { uyanik?.release() } catch (_: Exception) {}; try { ag?.release() } catch (_: Exception) {}; super.onDestroy() }

  companion object {
    private const val NO = 7311; private const val KANAL = "nur-yayin"; private const val SESSIZ = "nur.SESSIZ"
    @Volatile private var sinif: MikserServisi? = null
    @Volatile private var yansima = false
    fun baslat(c: Context) { try { ContextCompat.startForegroundService(c, Intent(c, MikserServisi::class.java)) } catch (e: Exception) { Motor.bildir("hata", mapOf("nerede" to "servis", "mesaj" to e.message)) } }
    /** Bildirimi ve servis türünü yeniler. Mikrofon açılırken servis mikrofon türüne geçer. */
    fun tazele(c: Context, mik: Boolean = false) { val s = sinif; if (s != null) s.one(mik || Motor.konus || Motor.k.ortam.acik) else if (Motor.calisiyor) baslat(c) }
    /** Başka uygulamanın sesini almadan önce Android servisin bu türde olmasını şart koşar. */
    fun yansimaTuru(c: Context, x: Boolean): Boolean { if (x) { var i = 0; while (sinif == null && i++ < 30) Thread.sleep(100) }; yansima = x; return sinif?.one(Motor.konus || Motor.k.ortam.acik) ?: false }
    fun durdur(c: Context) { sinif?.let { ServiceCompat.stopForeground(it, ServiceCompat.STOP_FOREGROUND_REMOVE); it.stopSelf() } ?: c.stopService(Intent(c, MikserServisi::class.java)) }
  }
}
