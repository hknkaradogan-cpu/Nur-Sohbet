package expo.modules.nurmikser

import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

const val SR = 44100
/** Bir AAC karesi: 1024 örnek, yaklaşık 23 ms. */
const val BLOK = 1024

/** Kaydırıcı yüzdesini kulağa doğal gelen kazanca çevirir: %75 -4 dB, %20 -22 dB. */
fun kazanc(yuzde: Float): Float = (yuzde.coerceIn(0f, 100f) / 100f).pow(1.6f)

/** Çift kanallı ses için halka tampon. Müzik çalar yazar, mikser okur. */
class Halka(private val kap: Int) {
  private val v = FloatArray(kap * 2)
  private var bas = 0
  private var dolu = 0
  val sayi: Int get() = synchronized(this) { dolu }
  fun yaz(k: FloatArray, n: Int) = synchronized(this) {
    for (i in 0 until n) {
      if (dolu == kap) { bas = (bas + 1) % kap; dolu-- }
      val p = (bas + dolu) % kap * 2
      v[p] = k[i * 2]; v[p + 1] = k[i * 2 + 1]; dolu++
    }
  }
  fun oku(h: FloatArray, n: Int): Int = synchronized(this) {
    val m = min(n, dolu)
    for (i in 0 until m) { val p = bas * 2; h[i * 2] = v[p]; h[i * 2 + 1] = v[p + 1]; bas = (bas + 1) % kap }
    dolu -= m
    java.util.Arrays.fill(h, m * 2, n * 2, 0f)
    m
  }
  /** Çift kanallı 16 bit örnekleri yazar (başka uygulamanın sesi). Tepe düzeyini döndürür. */
  fun yazKisa(k: ShortArray, n: Int): Float = synchronized(this) {
    var t = 0
    for (i in 0 until n) { if (dolu == kap) { bas = (bas + 1) % kap; dolu-- }; val p = (bas + dolu) % kap * 2; val a = k[i * 2].toInt(); val b = k[i * 2 + 1].toInt(); v[p] = a / 32768f; v[p + 1] = b / 32768f; dolu++; t = max(t, max(abs(a), abs(b))) }
    t / 32768f
  }
  private var kesir = 0.0
  /** İki ses kartının saati birbirini tutmaz. Tampon dolup boşaldıkça okuma hızı binde üçe kadar değişir; atlama ve tık sesi olmaz. */
  fun okuUyumlu(h: FloatArray, n: Int, hedef: Int): Boolean = synchronized(this) {
    val hiz = 1.0 + ((dolu - hedef).toDouble() / hedef * .003).coerceIn(-.003, .003)
    if (dolu < (kesir + n * hiz).toInt() + 2) { java.util.Arrays.fill(h, 0, n * 2, 0f); return@synchronized false }
    var p = kesir
    for (i in 0 until n) { val k = p.toInt(); val t = (p - k).toFloat(); val a = (bas + k) % kap * 2; val b = (bas + k + 1) % kap * 2; h[i * 2] = v[a] + (v[b] - v[a]) * t; h[i * 2 + 1] = v[a + 1] + (v[b + 1] - v[a + 1]) * t; p += hiz }
    val git = p.toInt(); bas = (bas + git) % kap; dolu -= git; kesir = p - git; true
  }
  fun bosalt() = synchronized(this) { bas = 0; dolu = 0; kesir = 0.0 }
}

/** Tek kanallı halka: mikrofon. */
class TekHalka(private val kap: Int) {
  private val v = FloatArray(kap)
  private var bas = 0
  var sayi = 0
    private set
  fun yaz(k: ShortArray, n: Int) { for (i in 0 until n) { if (sayi == kap) { bas = (bas + 1) % kap; sayi-- }; v[(bas + sayi) % kap] = k[i] / 32768f; sayi++ } }
  fun oku(h: FloatArray, n: Int): Boolean { if (sayi < n) return false; for (i in 0 until n) { h[i] = v[bas]; bas = (bas + 1) % kap }; sayi -= n; return true }
  fun birak(kalsin: Int) { while (sayi > kalsin) { bas = (bas + 1) % kap; sayi-- } }
  fun bosalt() { bas = 0; sayi = 0 }
}

/** Uğultu kesici: 85 Hz altını atar. */
class YuksekGecis(f: Double = 85.0) {
  private val b0: Float; private val b1: Float; private val b2: Float; private val a1: Float; private val a2: Float
  private var x1 = 0f; private var x2 = 0f; private var y1 = 0f; private var y2 = 0f
  init {
    val w = 2 * Math.PI * f / SR; val al = sin(w) / 1.41421356; val c = cos(w); val a0 = 1 + al
    b0 = ((1 + c) / 2 / a0).toFloat(); b1 = (-(1 + c) / a0).toFloat(); b2 = b0; a1 = (-2 * c / a0).toFloat(); a2 = ((1 - al) / a0).toFloat()
  }
  fun isle(x: Float): Float { val y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = if (abs(y) < 1e-15f) 0f else y; return y }
}

/** Cami yankısı: dört tarak, iki geçiş süzgeci. */
class Yanki {
  private class Tarak(n: Int) { val b = FloatArray(n); var i = 0; var s = 0f
    fun f(x: Float): Float { val y = b[i]; s = y * .72f + s * .28f; b[i] = x + s * .84f; if (++i == b.size) i = 0; return y } }
  private class Gecis(n: Int) { val b = FloatArray(n); var i = 0
    fun f(x: Float): Float { val y = b[i]; b[i] = x + y * .5f; if (++i == b.size) i = 0; return y - x * .5f } }
  private val sol = arrayOf(1557, 1617, 1491, 1422).map { Tarak(it * 13 / 10) }
  private val sag = arrayOf(1580, 1640, 1514, 1445).map { Tarak(it * 13 / 10) }
  private val g1 = arrayOf(Gecis(225), Gecis(556)); private val g2 = arrayOf(Gecis(248), Gecis(579))
  var l = 0f; var r = 0f
  fun isle(x: Float) { var a = 0f; var b = 0f; for (t in sol) a += t.f(x); for (t in sag) b += t.f(x); for (t in g1) a = t.f(a); for (t in g2) b = t.f(b); l = a * .25f; r = b * .25f }
}

/** Taşmayı önleyen sınırlayıcı: yüksek sesler patlamadan yumuşakça iner. */
class Sinirlayici {
  private var g = 1f
  fun isle(v: FloatArray, n: Int): Float {
    var tepe = 0f
    for (i in 0 until n) {
      val t = max(abs(v[i * 2]), abs(v[i * 2 + 1])); val h = if (t * g > .92f) .92f / t else 1f
      g = if (h < g) h else min(1f, g + .00004f)
      val a = (v[i * 2] * g).coerceIn(-.98f, .98f); val b = (v[i * 2 + 1] * g).coerceIn(-.98f, .98f)
      v[i * 2] = a; v[i * 2 + 1] = b; tepe = max(tepe, max(abs(a), abs(b)))
    }
    return tepe
  }
}

/** Kısa sesleri (uyarı, efekt) üst üste çalabilen küçük çalar. */
class KisaCalar {
  private class Ses(val v: FloatArray) { var i = 0 }
  private val l = ArrayList<Ses>()
  fun cal(v: FloatArray) = synchronized(l) { if (l.size > 5) l.removeAt(0); l.add(Ses(v)) }
  fun sus() = synchronized(l) { l.clear() }
  fun doldur(h: FloatArray, n: Int) {
    java.util.Arrays.fill(h, 0, n * 2, 0f)
    synchronized(l) {
      val it = l.iterator()
      while (it.hasNext()) { val s = it.next(); val m = min(n, s.v.size - s.i); for (k in 0 until m) { val x = s.v[s.i + k]; h[k * 2] += x; h[k * 2 + 1] += x }; s.i += m; if (s.i >= s.v.size) it.remove() }
    }
  }
}
