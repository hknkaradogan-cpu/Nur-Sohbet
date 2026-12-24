package expo.modules.nurmikser

import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sqrt

// Mikserin çekirdeği. Android'e bağlı değildir: aynı kod bilgisayarda da gerçek sesle sınanır (tests/mikser).

/** Bir ses kanalı: açık mı, kaydırıcısı kaçta, son ölçülen tepe değeri. */
class Kanal(@Volatile var acik: Boolean, @Volatile var ses: Float) { @Volatile var tepe = 0f; var g = 0f }

private const val SN = BLOK / SR.toFloat() // bir bloğun süresi, saniye

/**
 * Telefonun hoparlöründen çıkıp mikrofona kaçan müziği öğrenir.
 * Kulaklık yokken mikrofon müziği de duyar; bu ses konuşma sanılırsa müzik boşuna kısılır, kısılınca geri gelir, durmadan iner çıkar.
 * Çalınan sesin gücü ile mikrofonun gücü arasındaki ilişki (ne kadar, kaç milisaniye sonra) ölçülür, beklenen kaçak hesaplanır.
 */
class KacakTahmini {
  private val x = DoubleArray(UZUN); private var i = 0
  private val ex = DoubleArray(UZUN); private val exx = DoubleArray(UZUN); private val exy = DoubleArray(UZUN); private var ey = 0.0; private var eyy = 0.0; private var say = 0
  private var iz = 0.0; private var xS = 0.0; private var yS = 0.0
  /** Mikrofona ulaşan güç payı ve gecikme (blok). Mikrofon kapanıp açılsa da korunur. */
  var oran = 0.0; private set
  var gecikme = 0; private set
  fun baslat() { for (k in 0 until UZUN) { ex[k] = 0.0; exx[k] = 0.0; exy[k] = 0.0 }; ey = 0.0; eyy = 0.0; say = 0; iz = 0.0; xS = 0.0; yS = 0.0 }
  /** calinan: o blokta hoparlöre giden güç. mik: mikrofonun gücü. Döner: mikrofonda beklenen kaçak gücü. */
  fun isle(calinan: Float, mik: Float): Float {
    i = (i + 1) % UZUN; x[i] = calinan.toDouble(); val y = mik.toDouble(); val u = 1 - exp(-SN / 2.5)
    ey += (y - ey) * u; eyy += (y * y - eyy) * u; if (say < 100000) say++
    var enIyi = 0.0; var d = -1
    for (k in 0 until UZUN) {
      val v = x[(i - k + UZUN) % UZUN]; ex[k] += (v - ex[k]) * u; exx[k] += (v * v - exx[k]) * u; exy[k] += (v * y - exy[k]) * u
      val vx = exx[k] - ex[k] * ex[k]; val vy = eyy - ey * ey; val c = exy[k] - ex[k] * ey
      if (c > 0 && vx > 1e-16 && vy > 1e-18 && vx > .06 * ex[k] * ex[k]) { val r = c * c / (vx * vy); if (r > enIyi) { enIyi = r; d = k } }
    }
    if (d >= 0 && say > 60 && enIyi > .55) { val c = exy[d] - ex[d] * ey; val a = c / (exx[d] - ex[d] * ex[d]); oran += (a - oran) * .12; gecikme = d }
    else if (calinan < 1e-9f) oran *= .9999
    // Mikrofon, kaçan müzikten daha sessiz olamaz. Müzik çalarken mikrofon beklenenden sessizse kaçak sanıldığı kadar büyük değildir (yankı önleyici onu zaten silmiştir ya da ses kısılmıştır): tahmin hemen indirilir.
    // Yoksa konuşma ile kısmanın rastgele denk gelişi kaçak sanılır ve asıl konuşma duyulmaz.
    val xg = x[(i - gecikme + UZUN) % UZUN]; xS += (xg - xS) * .15; yS += (y - yS) * .15
    if (say > 12 && xS > 1e-9 && oran * xS > yS * 1.8) oran += (yS * 1.2 / xS - oran) * .3
    var t = 0.0; for (k in max(0, gecikme - 2)..min(UZUN - 1, gecikme + 3)) t = max(t, x[(i - k + UZUN) % UZUN])
    iz = max(t * oran, iz * .74) // odanın çınlaması
    return iz.toFloat()
  }
  private companion object { const val UZUN = 52 } // en çok 1,2 saniye gecikme
}

/**
 * Konuşma algılama. Mikrofonun kazançtan ÖNCEKİ sesine bakar: kazanç kaydırıcısı yalnızca sesin yüksekliğini değiştirir, algılamayı etkilemez.
 * Eşik, odanın gürültüsüne ve hoparlörden kaçan müziğe göre kendini ayarlar; hassasiyet bu eşiği yukarı ya da aşağı taşır.
 */
class KonusmaAlgi {
  /** 0: yalnızca yüksek ses, 100: fısıltı bile. */
  @Volatile var hassasiyet = 50f
  val kacak = KacakTahmini()
  @Volatile var duzey = 0f; private set
  @Volatile var esik = .006f; private set
  var konusma = false; private set
  private var taban = .003f; private var ust = 0
  fun baslat() { konusma = false; ust = 0; duzey = 0f; taban = min(taban, .006f); kacak.baslat() }
  fun isle(rms: Float, calinanGuc: Float): Boolean {
    val h = hassasiyet.coerceIn(0f, 100f); duzey = rms
    val kac = sqrt(kacak.isle(calinanGuc, rms * rms))
    // Oda gürültüsü: aşağı hızlı, yukarı yavaş izlenir. Uzun ve kesintisiz bir okuyuş gürültü sanılmaz.
    taban = when { rms < taban -> taban * .88f + rms * .12f; konusma -> min(rms, taban * 1.0019f); else -> min(rms, taban * 1.0081f) }.coerceIn(.0002f, .05f)
    val enAz = 10f.pow((-24f - .38f * h) / 20f); val pay = 10f.pow((16f - .12f * h) / 20f); val kpay = 10f.pow((6.5f - .05f * h) / 20f)
    esik = max(enAz, max(taban * pay, kac * kpay))
    if (rms > esik) ust++ else if (rms < esik * .7f) ust = 0
    konusma = ust >= 2 || (konusma && ust > 0)
    return konusma
  }
}

/** Konuşmanın yoğun olduğu 170-4000 Hz bandı. Tavan vantilatörü uğultusu ve tıslama algılamaya karışmaz. */
private class KonusmaBandi { private val y = YuksekGecis(170.0); private var a = 0f; private var b = 0f
  fun isle(x: Float): Float { a += (y.isle(x) - a) * .42f; b += (a - b) * .42f; return b } }

/** Beş kanalı tek yayına karıştırır; konuşma sürerken müziği yumuşakça kısar (sidechain). Müzik hiç durmaz, yalnızca düzeyi değişir. */
class Karistirici {
  val muzik = Kanal(true, 90f); val mikrofon = Kanal(true, 85f); val uyari = Kanal(true, 60f); val ortam = Kanal(false, 50f); val efekt = Kanal(true, 40f)
  val kanallar = mapOf("muzik" to muzik, "mikrofon" to mikrofon, "uyari" to uyari, "ortam" to ortam, "efekt" to efekt)
  /** Otomatik müzik kısma ve konuşurken müziğin yüzdesi. */
  @Volatile var kisAcik = true
  @Volatile var kisSeviye = 20f
  /** Akıllı: müzik yalnızca konuşurken kısılır. Elle: mikrofon açık kaldıkça kısık durur. */
  @Volatile var akilli = true
  @Volatile var atak = 150f
  @Volatile var birak = 1000f
  @Volatile var bekle = 800f
  @Volatile var kapi = true
  @Volatile var otoSes = true
  @Volatile var yanki = 0f
  val algi = KonusmaAlgi()
  @Volatile var konus = false
  @Volatile var konusuyor = false; private set
  /** Müziğin şu an yayına gittiği yüzde (konuşurken kısılmış hâli). */
  @Volatile var anlik = 90f; private set
  @Volatile private var acil = false
  private var kis = 0f; private var gN = kazanc(90f); private var gD = kazanc(20f); private var gA = 0f; private var agc = 1.6f; private var guc = HEDEF * HEDEF / 2.56f; private var vg = 0f; private var sonSes = 1e9f
  private val yg = YuksekGecis(); private val bMik = KonusmaBandi(); private val bYer = KonusmaBandi(); private val yn = Yanki(); private val sn = Sinirlayici()
  private val gec = FloatArray(BLOK * ILERI); private var gi = 0; private val tp = FloatArray(ILERI + 1); private var vl = 1f
  fun mikSifirla() { algi.baslat(); vg = 0f; sonSes = 1e9f; java.util.Arrays.fill(gec, 0f); java.util.Arrays.fill(tp, 0f) }
  /** Geçiş beklemeden susturur. */
  fun acilSustur() { acil = true }
  fun baslat() { kis = 0f; konusuyor = false; gN = kazanc(muzik.ses); gD = kazanc(min(muzik.ses, kisSeviye)); anlik = muzik.ses }

  /**
   * Bir blok (1024 örnek, 23 ms) karıştırır.
   * mus: müzik yolu (çift kanal). ses: mikrofon (tek kanal), mikVar değilse yok sayılır. uy, ef: uyarı ve efekt. yerel: o anda telefonun hoparlöründen çalınan ses (tek kanal), kulaklık varsa boş verilir.
   * cik: yayına giden ses. Dönen değer çıkışın tepe düzeyi.
   */
  fun isle(mus: FloatArray, muzikVar: Boolean, ses: FloatArray, mikVar: Boolean, uy: FloatArray, ef: FloatArray, yerel: FloatArray?, cik: FloatArray): Float {
    // Mikrofon: uğultu atılır; konuşma algılama ayrı, dar bir bantta ve kazançtan önce yapılır
    var top = 0f; var dar = 0f; var cal = 0f; var mt = 0f
    if (mikVar) for (i in 0 until BLOK) { val x = yg.isle(ses[i]); ses[i] = x; top += x * x; mt = max(mt, abs(x)); val b = bMik.isle(x); dar += b * b; if (yerel != null) { val y = bYer.isle(yerel[i]); cal += y * y } }
    else java.util.Arrays.fill(ses, 0f)
    if (acil) { acil = false; vg = 0f; java.util.Arrays.fill(gec, 0f); java.util.Arrays.fill(ses, 0f); java.util.Arrays.fill(tp, 0f); mt = 0f }
    for (j in 0 until ILERI) tp[j] = tp[j + 1]; tp[ILERI] = mt
    val rms = sqrt(top / BLOK); val konusma = mikVar && algi.isle(sqrt(dar / BLOK), cal / BLOK)
    // Ses dengeleme: konuşmanın ortalama gücü hedefe getirilir. Alçak sesle konuşan yükseltilir, bağıran indirilir; yoksa yüksek ses sınırlayıcıyı çalıştırıp müziği de aşağı çekerdi.
    if (konusma) { sonSes = 0f; val g = rms * rms; guc += (g - guc) * (if (g > guc) .06f else .02f); if (otoSes) agc += ((HEDEF / sqrt(max(guc, 1e-7f))).coerceIn(.3f, 6f) - agc) * .08f else agc = 1f } else sonSes += SN * 1000f
    konusuyor = konus && mikVar && (!akilli || sonSes < bekle)
    // Sidechain: atak süresinde iner, bekleme bitince bırakma süresinde döner. Geçiş desibel üzerinden ve yumuşak eğriyle.
    kis = if (kisAcik && konusuyor) min(1f, kis + SN * 1000f / max(20f, atak)) else max(0f, kis - SN * 1000f / max(50f, birak))
    val s = kis * kis * (3 - 2 * kis)
    gN += (kazanc(muzik.ses) - gN) * .4f; gD += (kazanc(min(muzik.ses, kisSeviye)) - gD) * .4f; gA += ((if (muzik.acik && muzikVar) 1f else 0f) - gA) * .45f; if (gA < .0005f) gA = 0f
    val d0 = max(gD, .0008f); val dg = if (gN < .0008f) gN else (gN * (d0 / gN).pow(s)).let { if (kis >= 1f && gD < .0009f) 0f else it }
    anlik = 100f * dg.pow(1 / 1.6f); val hM = gA * dg
    val hU = if (uyari.acik) kazanc(uyari.ses) else 0f; val hE = if (efekt.acik) kazanc(efekt.ses) else 0f
    val or = if (ortam.acik) kazanc(ortam.ses) * 1.6f else 0f; val ko = if (konus && mikrofon.acik) kazanc(mikrofon.ses) * agc * 1.35f else 0f
    val hV = if (!mikVar) 0f else max(or, if (!kapi || sonSes < 420f) ko else ko * .1f)
    val yk = yanki / 100f; val m0 = muzik.g; val u0 = uyari.g; val e0 = efekt.g; val v0 = vg
    vg += (hV - vg) * (if (hV > vg) .7f else .12f); muzik.g = hM; uyari.g += (hU - uyari.g) * .5f; efekt.g += (hE - efekt.g) * .5f
    // Sesin kendi sınırlayıcısı: 70 ms ilerisini gördüğü için patlayan heceler önceden, bozulmadan indirilir. Böylece yüksek ses müziği aşağı çekmez.
    val vm = max(v0, vg); val l0 = tavan(tp[0] * vm); val hd = min(l0, tavan(tp[1] * vm)); val vl0 = min(vl, l0); vl = if (hd < vl0) hd else min(hd, vl0 + .05f)
    var tM = 0f; var tV = 0f; var tU = 0f; var tE = 0f
    for (i in 0 until BLOK) {
      // Mikrofon 70 ms bekletilir: kapı ve müzik, konuşmanın ilk hecesi yayına çıkmadan açılmış olur
      val sg = gec[gi]; gec[gi] = ses[i]; if (++gi == gec.size) gi = 0
      val k = (i + 1f) / BLOK; val mg = m0 + (hM - m0) * k; val v = sg * (v0 + (vg - v0) * k) * (vl0 + (vl - vl0) * k); val ug = u0 + (uyari.g - u0) * k; val fg = e0 + (efekt.g - e0) * k
      val mL = mus[i * 2] * mg; val mR = mus[i * 2 + 1] * mg; val u1 = uy[i * 2] * ug; val f1 = ef[i * 2] * fg
      if (yk > 0f) yn.isle(v)
      cik[i * 2] = mL + v + u1 + f1 + if (yk > 0f) yn.l * yk else 0f; cik[i * 2 + 1] = mR + v + u1 + f1 + if (yk > 0f) yn.r * yk else 0f
      tM = max(tM, max(abs(mL), abs(mR))); tV = max(tV, abs(v)); tU = max(tU, abs(u1)); tE = max(tE, abs(f1))
    }
    muzik.tepe = max(muzik.tepe, tM); uyari.tepe = max(uyari.tepe, tU); efekt.tepe = max(efekt.tepe, tE)
    if (konus || !ortam.acik) mikrofon.tepe = max(mikrofon.tepe, tV) else ortam.tepe = max(ortam.tepe, tV)
    return sn.isle(cik, BLOK)
  }
  private companion object { const val ILERI = 3; const val HEDEF = .14f; const val TAVAN = .7f }
  private fun tavan(t: Float) = if (t > TAVAN) TAVAN / t else 1f
}
