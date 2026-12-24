package expo.modules.nurmikser

import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class NurMikserModule : Module() {
  private val c: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  override fun definition() = ModuleDefinition {
    Name("NurMikser")
    Events("olcu", "dilim", "parca", "durum", "mikrofon", "hata")
    OnCreate { Motor.olay = { ad, v -> this@NurMikserModule.sendEvent(ad, v) } }
    OnDestroy { Motor.olay = null }

    AsyncFunction("basla") { baslik: String -> Motor.baslik = baslik; Motor.basla(c) }
    AsyncFunction("durdur") { Motor.durdur() }
    Function("calisiyor") { Motor.calisiyor }
    AsyncFunction("yayinBasla") { bit: Int -> Motor.yayinBasla(bit) }
    AsyncFunction("yayinDurdur") { Motor.yayinDurdur() }
    Function("kanal") { ad: String, acik: Boolean, ses: Double -> Motor.kanallar[ad]?.let { it.acik = acik; it.ses = ses.toFloat() }; if (ad == "ortam") Motor.ortamAyar() }
    Function("konus") { ac: Boolean -> Motor.konusAyar(ac) }
    Function("acilSessiz") { Motor.acilSessiz() }
    Function("kisma") { acik: Boolean, seviye: Double -> Motor.kisAcik = acik; Motor.kisSeviye = seviye.toFloat() }
    Function("mikrofonAyari") { gurultu: Boolean, yankiEngel: Boolean, kapi: Boolean, otoSes: Boolean, yanki: Double -> Motor.kapi = kapi; Motor.otoSes = otoSes; Motor.yanki = yanki.toFloat(); Motor.mikAyar(gurultu, yankiEngel) }
    Function("yerelSes") { ses: Double -> Motor.yerel = ses.toFloat() }
    Function("cal") { url: String, kimlik: String, konum: Double -> Motor.cal(url, kimlik, konum.toLong()) }
    Function("sonraki") { url: String?, kimlik: String? -> Motor.sonraki(url, kimlik) }
    Function("oynat") { ac: Boolean -> Motor.oynat(ac) }
    Function("git") { ms: Double -> Motor.git(ms.toLong()) }
    Function("sus") { Motor.sus() }
    Function("efekt") { ad: String -> Motor.efektCal(ad) }
    Function("efektSus") { Motor.efektSus() }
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
