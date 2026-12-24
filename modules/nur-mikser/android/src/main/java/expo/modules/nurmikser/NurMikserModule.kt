package expo.modules.nurmikser

import android.app.Activity
import android.content.ComponentName
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjectionConfig
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.PowerManager
import android.provider.MediaStore
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

private const val ISTEK = 7312

class NurMikserModule : Module() {
  private val c: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private var bekleyen: Promise? = null
  override fun definition() = ModuleDefinition {
    Name("NurMikser")
    Events("olcu", "dilim", "parca", "durum", "mikrofon", "hata", "uygulama", "odak", "dondu", "kumanda", "hat", "hatDinle")
    OnCreate { Motor.olay = { ad, v -> this@NurMikserModule.sendEvent(ad, v) } }
    OnDestroy { Motor.olay = null }

    AsyncFunction("basla") { baslik: String -> Motor.baslik = baslik; Motor.basla(c) }
    AsyncFunction("durdur") { Motor.durdur() }
    Function("calisiyor") { Motor.calisiyor }
    AsyncFunction("yayinBasla") { bit: Int, dilimMs: Int -> Motor.yayinBasla(bit, dilimMs) }
    AsyncFunction("yayinDurdur") { HatYayin.kapat(); Motor.yayinDurdur() }
    // Canlı hat: yayıncı ucu ve dinleyici ucu
    Function("hatAc") { url: String, jeton: String -> HatYayin.ac(url, jeton) }
    Function("hatKapat") { HatYayin.kapat() }
    Function("dinleAc") { url: String -> HatDinle.ac(url) }
    Function("dinleKapat") { HatDinle.kapat() }
    Function("dinleSes") { ses: Double -> HatDinle.sesi(ses.toFloat()) }
    Function("kanal") { ad: String, acik: Boolean, ses: Double -> Motor.k.kanallar[ad]?.let { it.acik = acik; it.ses = ses.toFloat() }; if (ad == "ortam") Motor.ortamAyar() }
    Function("konus") { ac: Boolean -> Motor.konusAyar(ac) }
    Function("acilSessiz") { Motor.acilSessiz() }
    /** Otomatik müzik kısma: açık mı, konuşurken müziğin yüzdesi. */
    Function("kisma") { acik: Boolean, seviye: Double -> Motor.k.kisAcik = acik; Motor.k.kisSeviye = seviye.toFloat() }
    /** Konuşma algılama: akıllı mı elle mi, hassasiyet (0-100), iniş, dönüş ve bekleme süreleri (ms). */
    Function("algilama") { akilli: Boolean, hassasiyet: Double, atak: Double, birak: Double, bekle: Double -> Motor.k.let { it.akilli = akilli; it.algi.hassasiyet = hassasiyet.toFloat(); it.atak = atak.toFloat(); it.birak = birak.toFloat(); it.bekle = bekle.toFloat() } }
    Function("mikrofonAyari") { gurultu: Boolean, yankiEngel: Boolean, kapi: Boolean, otoSes: Boolean, yanki: Double -> Motor.k.kapi = kapi; Motor.k.otoSes = otoSes; Motor.k.yanki = yanki.toFloat(); Motor.mikAyar(gurultu, yankiEngel) }
    Function("yerelSes") { ses: Double -> Motor.yerel = ses.toFloat() }
    Function("cal") { url: String, kimlik: String, konum: Double, oynasin: Boolean -> Motor.cal(url, kimlik, konum.toLong(), oynasin) }
    Function("sonraki") { url: String?, kimlik: String? -> Motor.sonraki(url, kimlik) }
    Function("parcaAdi") { ad: String -> if (Motor.parcaAd != ad) { Motor.parcaAd = ad; if (Motor.calisiyor) MikserServisi.tazele(c) } }
    Function("oynat") { ac: Boolean -> Motor.oynat(ac) }
    Function("git") { ms: Double -> Motor.git(ms.toLong()) }
    Function("sus") { Motor.sus() }
    Function("efekt") { ad: String -> Motor.efektCal(ad) }
    Function("efektSus") { Motor.efektSus() }

    // Başka uygulamanın sesi: önce Android'in onay penceresi açılır, izin verilirse ses miksere girer
    Function("uygulamaDestek") { Build.VERSION.SDK_INT >= 29 }
    AsyncFunction("uygulamaAc") { soz: Promise ->
      bekleyen?.resolve("vazgeçildi"); bekleyen = null
      val m = c.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
      // Tek uygulama seçtirme penceresi yerine doğrudan tek onay: yakalanan yalnızca sestir
      val i = if (Build.VERSION.SDK_INT >= 34) m.createScreenCaptureIntent(MediaProjectionConfig.createConfigForDefaultDisplay()) else m.createScreenCaptureIntent()
      appContext.throwingActivity.startActivityForResult(i, ISTEK); bekleyen = soz
    }
    AsyncFunction("uygulamaKapat") { Motor.uygulamaKapat(null) }
    OnActivityResult { _, p ->
      if (p.requestCode != ISTEK) return@OnActivityResult
      val soz = bekleyen ?: return@OnActivityResult; bekleyen = null; val v = p.data
      if (p.resultCode != Activity.RESULT_OK || v == null) soz.resolve("red") else Thread { soz.resolve(Motor.uygulamaAc(p.resultCode, v)) }.start()
    }

    // Yayın arkada kesilmesin: pil izni ve yarım kalan yayının nedeni
    Function("pilSerbest") { (c.getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(c.packageName) }
    AsyncFunction("pilIste") { appContext.throwingActivity.startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + c.packageName))) }
    Function("xiaomi") { Build.MANUFACTURER.lowercase() in listOf("xiaomi", "redmi", "poco") }
    /** Xiaomi'nin uygulama başına pil sayfası ("Kısıtlama yok" burada seçilir). Yoksa uygulama ayrıntıları açılır. */
    AsyncFunction("pilSayfasi") {
      val a = appContext.throwingActivity; val ad = c.applicationInfo.loadLabel(c.packageManager).toString()
      val l = listOf(Intent().setComponent(ComponentName("com.miui.powerkeeper", "com.miui.powerkeeper.ui.HiddenAppsConfigActivity")).putExtra("package_name", c.packageName).putExtra("package_label", ad), Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + c.packageName)))
      for (i in l) try { a.startActivity(i); break } catch (_: Exception) {}
    }
    Function("yarimYayin") { Tani.yarimYayin(c) }

    AsyncFunction("kayitBasla") { bit: Int -> Motor.kayitBasla(bit) }
    AsyncFunction("kayitDurdur") { Motor.kayitDurdur() }
    /** Kaydı telefonun Müzik klasörüne koyar, görünen yerini döndürür. */
    AsyncFunction("kayitSakla") { yol: String, ad: String ->
      val f = File(yol); if (!f.exists()) return@AsyncFunction null
      if (Build.VERSION.SDK_INT >= 29) {
        val v = ContentValues().apply { put(MediaStore.Audio.Media.DISPLAY_NAME, "$ad.m4a"); put(MediaStore.Audio.Media.MIME_TYPE, "audio/mp4"); put(MediaStore.Audio.Media.RELATIVE_PATH, Environment.DIRECTORY_MUSIC + "/Nur Dini Sohbet"); put(MediaStore.Audio.Media.IS_PENDING, 1) }
        val r = c.contentResolver; val u = r.insert(MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v) ?: return@AsyncFunction null
        r.openOutputStream(u)!!.use { o -> f.inputStream().use { it.copyTo(o) } }; v.clear(); v.put(MediaStore.Audio.Media.IS_PENDING, 0); r.update(u, v, null, null); f.delete(); "Müzik / Nur Dini Sohbet"
      } else { val k = File(c.getExternalFilesDir(Environment.DIRECTORY_MUSIC), "$ad.m4a"); f.copyTo(k, true); f.delete(); k.absolutePath }
    }
  }
}
