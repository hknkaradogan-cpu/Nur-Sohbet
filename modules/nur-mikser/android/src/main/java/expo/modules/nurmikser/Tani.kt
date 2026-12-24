package expo.modules.nurmikser

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.os.Build

/** Yayın yarıda kaldıysa nedenini bulur: telefon mu kapattı, uygulama mı çöktü, kullanıcı mı kapattı. Bilgi telefonda kalır. */
object Tani {
  private fun kutu(c: Context) = c.getSharedPreferences("nur-mikser", Context.MODE_PRIVATE)
  fun yayinda(c: Context, x: Boolean) { kutu(c).edit().putBoolean("yayinda", x).apply() }
  /** Son yayın düzgün bitmediyse nedeni, düzgün bittiyse boş. Bir kez okunur. */
  fun yarimYayin(c: Context): String? {
    if (Motor.calisiyor || !kutu(c).getBoolean("yayinda", false)) return null; yayinda(c, false)
    if (Build.VERSION.SDK_INT < 30) return "bilinmiyor"
    val s = try { (c.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getHistoricalProcessExitReasons(null, 0, 1).firstOrNull()?.reason } catch (_: Exception) { null }
    return when (s) {
      ApplicationExitInfo.REASON_CRASH, ApplicationExitInfo.REASON_CRASH_NATIVE, ApplicationExitInfo.REASON_ANR -> "coktu"
      ApplicationExitInfo.REASON_USER_REQUESTED, ApplicationExitInfo.REASON_USER_STOPPED -> "kapatildi"
      ApplicationExitInfo.REASON_LOW_MEMORY, ApplicationExitInfo.REASON_SIGNALED, ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE, ApplicationExitInfo.REASON_OTHER, 14 /* FREEZER */ -> "telefon"
      else -> "bilinmiyor"
    }
  }
}
