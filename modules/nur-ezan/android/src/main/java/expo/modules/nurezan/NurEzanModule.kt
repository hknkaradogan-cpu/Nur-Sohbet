package expo.modules.nurezan

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.abs

@SuppressLint("NewApi", "BatteryLife")
class NurEzanModule : Module() {
    private val c: Context get() = requireNotNull(appContext.reactContext).applicationContext
    private var dinleyici: SensorEventListener? = null
    private fun sensor() = c.getSystemService(SensorManager::class.java)

    override fun definition() = ModuleDefinition {
        Name("NurEzan")
        Events("onPusula")
        AsyncFunction("kur") { ayar: String -> if (desteklenir) { Depo.yaz(c, ayar); Kurucu.kur(c) } }
        AsyncFunction("durum") {
            val am = c.getSystemService(AudioManager::class.java); val sm = sensor()
            mapOf("destek" to desteklenir, "kesin" to (desteklenir && Kurucu.kesin(c)), "bildirim" to NotificationManagerCompat.from(c).areNotificationsEnabled(),
                "pil" to c.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(c.packageName), "xiaomi" to (Build.MANUFACTURER.lowercase() in listOf("xiaomi", "redmi", "poco")),
                "ses" to am.getStreamVolume(AudioManager.STREAM_ALARM) * 100 / am.getStreamMaxVolume(AudioManager.STREAM_ALARM).coerceAtLeast(1),
                "pusula" to (sm.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD) != null && (sm.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR) != null || sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) != null)), "plan" to Depo.plan(c))
        }
        AsyncFunction("dene") { saniye: Int -> if (desteklenir) Kurucu.dene(c, saniye) }
        AsyncFunction("cal") { kisa: Boolean, ozel: String? -> if (desteklenir) EzanServisi.basla(c, "Ezan", "Önizleme", kisa, ozel) }
        AsyncFunction("sus") { if (desteklenir) EzanServisi.dur(c) }
        AsyncFunction("widgetEkle") { buyuk: Boolean -> desteklenir && Widgetlar.ekle(c, buyuk) }
        AsyncFunction("ayarAc") { tur: String ->
            val paket = Uri.parse("package:${c.packageName}"); val uyg = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, paket)
            val hedef = when (tur) {
                "bildirim" -> if (Build.VERSION.SDK_INT >= 26) Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, c.packageName) else uyg
                "kesin" -> if (Build.VERSION.SDK_INT >= 31) Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, paket) else uyg
                "pil" -> Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, paket)
                "otomatik" -> Intent().setComponent(ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"))
                "ses" -> Intent(Settings.ACTION_SOUND_SETTINGS)
                else -> uyg
            }
            runCatching { c.startActivity(hedef.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.recoverCatching { c.startActivity(uyg.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess
        }
        Function("pusulaBasla") { lat: Double, lon: Double -> pusulaBasla(lat, lon) }
        Function("pusulaDur") { pusulaDur() }
        OnDestroy { pusulaDur() }
    }

    /** Gerçek kuzeye göre yön: döndürme vektörü, yoksa ivmeölçer ve manyetometre ("Nur Vakti" pusulası). */
    private fun pusulaBasla(lat: Double, lon: Double) {
        pusulaDur(); val sm = sensor(); val sapma = GeomagneticField(lat.toFloat(), lon.toFloat(), 0f, System.currentTimeMillis()).declination
        val rv = sm.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR); val acc = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER); val mag = sm.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)
        val g = FloatArray(3); val m = FloatArray(3); var gv = false; var mv = false; val rot = FloatArray(9); val yon = FloatArray(3); var yumusak = Float.NaN; var dogruluk = SensorManager.SENSOR_STATUS_ACCURACY_MEDIUM; var son = 0L
        fun ver() {
            SensorManager.getOrientation(rot, yon); val az = (Math.toDegrees(yon[0].toDouble()).toFloat() + sapma + 360f) % 360f
            yumusak = if (yumusak.isNaN()) az else { var d = az - yumusak; if (d > 180) d -= 360; if (d < -180) d += 360; (yumusak + d * .2f + 360f) % 360f }
            val t = System.currentTimeMillis(); if (t - son < 60) return; son = t
            sendEvent("onPusula", mapOf("yon" to yumusak.toDouble(), "dogruluk" to dogruluk, "duz" to (abs(Math.toDegrees(yon[1].toDouble())) < 35 && abs(Math.toDegrees(yon[2].toDouble())) < 35)))
        }
        val l = object : SensorEventListener {
            override fun onSensorChanged(e: SensorEvent) { when (e.sensor.type) {
                Sensor.TYPE_ROTATION_VECTOR -> { SensorManager.getRotationMatrixFromVector(rot, e.values); ver() }
                Sensor.TYPE_ACCELEROMETER -> { System.arraycopy(e.values, 0, g, 0, 3); gv = true }
                Sensor.TYPE_MAGNETIC_FIELD -> { System.arraycopy(e.values, 0, m, 0, 3); mv = true; if (rv == null && gv && SensorManager.getRotationMatrix(rot, null, g, m)) ver() }
            } }
            override fun onAccuracyChanged(s: Sensor, a: Int) { if (s.type == Sensor.TYPE_MAGNETIC_FIELD || s.type == Sensor.TYPE_ROTATION_VECTOR) dogruluk = a }
        }
        (rv ?: acc)?.let { sm.registerListener(l, it, SensorManager.SENSOR_DELAY_UI) }; mag?.let { sm.registerListener(l, it, SensorManager.SENSOR_DELAY_UI) }; dinleyici = l
    }
    private fun pusulaDur() { dinleyici?.let { sensor().unregisterListener(it) }; dinleyici = null }
}
