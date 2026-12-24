import expo.modules.nurmikser.*
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.*
import kotlin.random.Random

// Mikser çekirdeğinin sınaması: gerçek konuşma kaydı ve müzik, uygulamadaki kodun aynısından geçirilir, yayına giden ses ölçülür.
// Çalıştırma: scripts/mikser-test.sh
var kaldi = 0
fun de(b: Boolean, m: String) { println((if (b) "GECTI " else "KALDI ") + m); if (!b) kaldi++ }
fun wav(yol: String): FloatArray { val b = File(yol).readBytes(); var i = 12; while (String(b, i, 4) != "data") i += 8 + ByteBuffer.wrap(b, i + 4, 4).order(ByteOrder.LITTLE_ENDIAN).int; val s = ByteBuffer.wrap(b, i + 8, b.size - i - 8).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer(); return FloatArray(s.remaining()) { s.get(it) / 32768f } }
fun db(x: Double) = 20 * log10(max(x, 1e-9)); fun rms(v: FloatArray, a: Int, b: Int): Double { var t = 0.0; for (i in a until b) t += v[i] * v[i].toDouble(); return sqrt(t / max(1, b - a)) }
fun bir(x: Double) = (x * 10).roundToInt() / 10.0

/** İlahiye benzer müzik: nağme, uzun sesler ve kudüm vuruşları; düzeyi sürekli değişir. */
fun ilahi(sn: Double): FloatArray { val n = (sn * SR).toInt(); val o = FloatArray(n); val nota = doubleArrayOf(220.0, 247.0, 262.0, 294.0, 330.0, 294.0, 262.0, 247.0); var f = 0.0; val r = Random(4)
  for (i in 0 until n) { val t = i / SR.toDouble(); val no = (t / .8).toInt(); val ic = t / .8 - no; f += nota[no % 8] / SR; val zarf = (min(1.0, ic * 8) * (1 - .55 * ic)) * (.55 + .45 * sin(2 * PI * t / 11)); val ney = (sin(2 * PI * f) + .5 * sin(4 * PI * f) + .25 * sin(6 * PI * f)) * .22 * zarf
    val v = t % .8; val v2 = (t + .4) % 1.6; val kudum = exp(-v * 18) * sin(2 * PI * 95 * v) * .5 + exp(-v2 * 40) * (r.nextDouble() - .5) * .35; o[i] = (ney + kudum).toFloat() }; return o }

class Sonuc(val anlik: FloatArray, val muz: FloatArray, val cik: FloatArray, val kon: BooleanArray, val algi: BooleanArray)
/** Mikseri baştan sona çalıştırır. kacak: hoparlörden mikrofona kaçan müziğin katı (0: kulaklık takılı). */
fun calistir(k: Karistirici, muzik: FloatArray, mik: FloatArray, acik: (Double) -> Boolean, kacak: Double = 0.0, gecikme: Double = .32, gurultu: Double = .0012, yerel: (Karistirici) -> Double = { 1.0 }, kat: (Double) -> Double = { 1.0 }, hoparlor: Boolean = kacak > 0): Sonuc {
  val nb = muzik.size / BLOK; val an = FloatArray(nb); val mz = FloatArray(nb); val ko = BooleanArray(nb); val al = BooleanArray(nb); val cik = FloatArray(nb * BLOK); val mus = FloatArray(BLOK * 2); val ses = FloatArray(BLOK); val bos = FloatArray(BLOK * 2); val c = FloatArray(BLOK * 2); val r = Random(7); val yer = FloatArray(BLOK)
  val hop = FloatArray(muzik.size + SR * 2); val g = (gecikme * SR).toInt(); k.baslat(); var onceki = false
  for (b in 0 until nb) { val t = b * BLOK / SR.toDouble(); val a = acik(t); if (a != onceki) { k.konus = a; if (a) k.mikSifirla(); onceki = a }
    val yg = yerel(k); val ks = kacak * kat(t); for (i in 0 until BLOK) { val m = muzik[b * BLOK + i]; mus[i * 2] = m; mus[i * 2 + 1] = m; val h = (m * yg).toFloat(); hop[b * BLOK + i + g] = h; yer[i] = h }
    // Oda: doğrudan yol ve iki yansıma
    for (i in 0 until BLOK) { val p = b * BLOK + i; val ka = hop[p] * .8 + (if (p > 900) hop[p - 900] else 0f) * .45 + (if (p > 2600) hop[p - 2600] else 0f) * .25; ses[i] = (mik[p] + ka * ks + (r.nextDouble() - .5) * 2 * gurultu * 1.73).toFloat() }
    k.isle(mus, true, ses, a, bos, bos, if (hoparlor) yer else null, c)
    an[b] = k.anlik; mz[b] = k.muzik.g; ko[b] = k.konusuyor; al[b] = k.algi.konusma; for (i in 0 until BLOK) cik[b * BLOK + i] = c[i * 2] }
  return Sonuc(an, mz, cik, ko, al) }
fun yerlestir(sn: Double, konusma: FloatArray, araliklar: List<Pair<Double, Double>>, kat: Double = 1.0): FloatArray { val o = FloatArray((sn * SR).toInt()); for ((a, b) in araliklar) { var j = 0; for (i in (a * SR).toInt() until min(o.size, (b * SR).toInt())) { o[i] = (konusma[j % konusma.size] * kat).toFloat(); j++ } }; return o }
fun blok(t: Double) = (t * SR / BLOK).toInt()
/** Müziğin ilk kez verilen yüzdenin altına indiği ya da üstüne çıktığı an. */
fun an(s: Sonuc, bas: Double, f: (Float) -> Boolean): Double { for (b in blok(bas) until s.anlik.size) if (f(s.anlik[b])) return b * BLOK / SR.toDouble(); return -1.0 }

fun main(args: Array<String>) {
  val ham = wav(args[0]); val kt = .09f / rms(ham, 0, ham.size).toFloat(); val ks = FloatArray(ham.size) { ham[it] * kt } // telefona 30 cm uzaktan konuşma: yaklaşık -21 dBFS
  // Konuşma kaydının sesli bölümünü al: başındaki sessizlik ölçümü bozmasın
  var ilk = 0; while (rms(ks, ilk, ilk + 441) < .02) ilk += 441; val kon = ks.copyOfRange(ilk, ks.size); val m = ilahi(40.0); println("konuşma ${bir(kon.size / SR.toDouble())} sn, müzik 40 sn")

  println("\n-- 1-5: ilahi %90, konuşunca %20"); val k = Karistirici(); val s = calistir(k, m, yerlestir(40.0, kon, listOf(8.0 to 16.0, 24.0 to 30.0)), { it in 4.0..28.0 })
  de(s.anlik.slice(0 until blok(4.0)).all { abs(it - 90) < .5 }, "1 mikrofon kapalı: müzik %${bir(s.anlik[blok(3.0)].toDouble())}")
  de(s.anlik.slice(blok(4.0) until blok(8.0)).all { abs(it - 90) < .5 }, "mikrofon açık, kimse konuşmuyor: müzik kısılmadı")
  val i1 = an(s, 8.0) { it < 89 }; val i2 = an(s, 8.0) { it < 20.5 }; de(i1 - 8 < .12, "2 konuşma ${((i1 - 8) * 1000).roundToInt()} ms içinde algılandı"); de(i2 - i1 in .08..0.2, "3 müzik %90 -> %20, iniş ${((i2 - i1) * 1000).roundToInt()} ms (ayar 150)")
  val orta = s.anlik.slice(blok(9.0) until blok(15.8)); de(orta.all { it < 21 } && orta.all { it > 19 }, "konuşma boyunca %20'de kaldı: ${orta.min()}..${orta.max()}"); de(s.muz.slice(blok(8.5) until blok(16.0)).min() > .07, "müzik kısıkken çalmayı sürdürdü, en düşük ${bir(db(s.muz.slice(blok(8.5) until blok(16.0)).min().toDouble()))} dB")
  val d1 = an(s, 16.0) { it > 21 }; val d2 = an(s, 16.0) { it > 89.5 }; de(d1 - 16 in .5..1.2, "4 konuşma bitti, ${((d1 - 16) * 1000).roundToInt()} ms bekledi"); de(d2 - d1 in .7..1.15, "müzik %90'a döndü, çıkış ${((d2 - d1) * 1000).roundToInt()} ms (ayar 1000)")
  val e = an(s, 28.0) { it > 21 }; val e2 = an(s, 28.0) { it > 89.5 }; de(e - 28 < .3 && e2 - 28 < 1.3, "5 konuşurken mikrofon kapandı: müzik ${((e2 - 28) * 1000).roundToInt()} ms'de eski düzeyinde"); de(s.muz.min() > .07, "bütün deneme boyunca müzik hiç kesilmedi")
  // Tık sesi: müzik kazancı bloktan bloğa en çok ne kadar değişti
  var adim = 0.0; for (b in 1 until s.muz.size) adim = max(adim, abs(db(s.muz[b].toDouble()) - db(s.muz[b - 1].toDouble()))); de(adim < 6, "geçiş yumuşak: 23 ms'de en çok ${bir(adim)} dB")

  println("\n-- Kazanç ve algılama ayrı"); for (g in listOf(10f, 100f)) { val q = Karistirici(); q.mikrofon.ses = g; val z = calistir(q, m, yerlestir(40.0, kon, listOf(8.0 to 16.0)), { it in 4.0..20.0 }); val a = an(z, 8.0) { it < 20.5 }; de(a > 0 && a - 8 < .35 && z.anlik[blok(12.0)] < 21, "mikrofon kazancı %${g.toInt()}: müzik yine ${((a - 8) * 1000).roundToInt()} ms'de %20'ye indi") }
  println("\n-- Hassasiyet"); for ((h, kat, bekl) in listOf(Triple(50f, .16, true), Triple(5f, .16, false), Triple(95f, .05, true), Triple(50f, .02, false))) { val q = Karistirici(); q.algi.hassasiyet = h; val z = calistir(q, m, yerlestir(40.0, kon, listOf(8.0 to 16.0), kat), { it in 4.0..20.0 }); val o = z.kon.slice(blok(8.3) until blok(16.0)).count { it } * 100 / (blok(16.0) - blok(8.3)); de((o > 85) == bekl && (o < 15) == !bekl, "hassasiyet ${h.toInt()}, konuşma ${bir(db(.09 * kat))} dB: müziğin kısık olduğu süre %$o") }
  println("\n-- Elle konuşma"); run { val q = Karistirici(); q.akilli = false; val z = calistir(q, m, yerlestir(40.0, kon, listOf(8.0 to 10.0)), { it in 4.0..20.0 }); val a = an(z, 4.0) { it < 20.5 }; de(a - 4 < .25 && z.anlik.slice(blok(4.4) until blok(20.0)).all { it < 20.5 }, "mikrofon açılınca ${((a - 4) * 1000).roundToInt()} ms'de %20, sussa da kısık"); val b = an(z, 20.0) { it > 89.5 }; de(b - 20 < 1.2, "mikrofon kapanınca ${((b - 20) * 1000).roundToInt()} ms'de %90") }
  println("\n-- Kısma kapalı"); run { val q = Karistirici(); q.kisAcik = false; val z = calistir(q, m, yerlestir(40.0, kon, listOf(8.0 to 16.0)), { it in 4.0..20.0 }); de(z.anlik.all { abs(it - 90) < .5 }, "otomatik kısma kapalıyken müzik hep %90") }
  println("\n-- Profiller"); for ((ad, n, d) in listOf(Triple("İlahi", 90f, 20f), Triple("Sohbet", 80f, 15f), Triple("Kur'an", 100f, 20f))) { val q = Karistirici(); q.muzik.ses = n; q.kisSeviye = d; val z = calistir(q, m, yerlestir(40.0, kon, listOf(8.0 to 16.0)), { it in 4.0..20.0 }); de(abs(z.anlik[blok(6.0)] - n) < .6 && abs(z.anlik[blok(12.0)] - d) < .6 && abs(z.anlik[blok(22.0)] - n) < .6, "$ad: %${z.anlik[blok(6.0)].roundToInt()} -> %${z.anlik[blok(12.0)].roundToInt()} -> %${z.anlik[blok(22.0)].roundToInt()}") }
  println("\n-- Süre ayarları"); run { val q = Karistirici(); q.atak = 500f; q.birak = 2500f; val z = calistir(q, m, yerlestir(40.0, kon, listOf(8.0 to 16.0)), { it in 4.0..30.0 }); val a = an(z, 8.0) { it < 89 }; val b = an(z, 8.0) { it < 20.5 }; val c = an(z, 16.0) { it > 21 }; val d = an(z, 16.0) { it > 89.5 }; de(b - a in .3..0.6 && d - c in 1.8..2.7, "iniş 500 ayarlandı ${((b - a) * 1000).roundToInt()} ms, dönüş 2500 ayarlandı ${((d - c) * 1000).roundToInt()} ms") }

  println("\n-- Telefon hoparlöründen çalarken (kulaklık yok): müzik mikrofona kaçıyor")
  for ((kc, gc) in listOf(.05 to .32, .15 to .32, .4 to .18, .4 to .7, 1.0 to .32)) { val q = Karistirici(); val z = calistir(q, m, yerlestir(40.0, kon, listOf(20.0 to 27.0)), { it in 4.0..38.0 }, kc, gc, yerel = { x -> kazanc(x.anlik) * .2 })
    val ilkY = z.kon.slice(blok(4.0) until blok(8.0)).count { it } * 100 / (blok(8.0) - blok(4.0)); val yan = z.kon.slice(blok(8.0) until blok(20.0)).count { it } * 100 / (blok(20.0) - blok(8.0)); val dog = z.kon.slice(blok(20.4) until blok(27.0)).count { it } * 100 / (blok(27.0) - blok(20.4)); val son = z.kon.slice(blok(30.0) until blok(38.0)).count { it } * 100 / (blok(38.0) - blok(30.0))
    de(yan <= 6 && son <= 6 && dog >= 92, "kaçak ${bir(db(kc))} dB, ${(gc * 1000).toInt()} ms: boşuna kısılma ilk 4 sn %$ilkY, sonra %$yan ve %$son; konuşurken kısık %$dog") }

  run { val q = Karistirici(); val z = calistir(q, m, yerlestir(40.0, kon, listOf(30.0 to 36.0)), { it in 4.0..38.0 }, .15, .32, yerel = { x -> kazanc(x.anlik) * .2 }, kat = { if (it > 15) 3.0 else 1.0 }); val y = z.kon.slice(blok(18.0) until blok(30.0)).count { it } * 100 / (blok(30.0) - blok(18.0)); val d = z.kon.slice(blok(30.4) until blok(36.0)).count { it } * 100 / (blok(36.0) - blok(30.4)); de(y <= 14 && d >= 92, "telefonun sesi yayında üç kat açıldı: boşuna kısılma %$y, konuşurken kısık %$d") }
  println("\n-- Hoparlör açık, kaçak yok (telefonun yankı önleyicisi silmiş)")
  val ton = FloatArray(SR * 40) { (.36 * sin(2 * PI * 500 * it / SR)).toFloat() }
  for ((ad, mz) in listOf("ilahi" to m, "tek düze müzik" to ton)) for (kay in listOf(0.0, 2.5, 5.0)) for (kt2 in listOf(1.0, .5)) for (gr in listOf(.0012, 1e-6)) { val q = Karistirici(); val ar = (0..3).map { kay - 3 + it * 13.0 to kay - 3 + it * 13.0 + 6.5 }.filter { it.first >= 0 }; val z = calistir(q, mz, yerlestir(40.0, kon, listOf(0.0 to max(0.0, kay - 3 + 6.5)).filter { it.second > 1 && kay < 3 } + ar, kt2), { it in 1.0..39.0 }, 0.0, .32, gr, yerel = { x -> kazanc(x.anlik) * .2 }, hoparlor = true)
    val ses = ar.filter { it.first > 6 && it.second < 38 }; val gec = ses.map { (a, _) -> ((an(z, a) { it < 25 } - a) * 1000).roundToInt() }; val kis = ses.map { (a, b) -> z.kon.slice(blok(a + .4) until blok(b)).count { it } * 100 / (blok(b) - blok(a + .4)) }; val bos = ses.map { (_, b) -> z.kon.slice(blok(b + 1.3) until min(z.kon.size, blok(min(39.0, b + 6.0)))).let { l -> if (l.isEmpty()) 0 else l.count { it } * 100 / l.size } }
    de(gec.all { it in 0..400 } && kis.all { it >= 95 } && bos.all { it <= 5 }, "$ad, konuşma ${if (kt2 < 1) "alçak" else "normal"}, oda ${if (gr > 1e-4) "sesli" else "sessiz"}, başlangıç $kay: iniş ms $gec, kısık % $kis, sustuktan sonra % $bos") }
  println("\n-- Uzun, kesintisiz okuyuş"); run { val n = SR * 40; val o = FloatArray(n) { val t = it / SR.toDouble(); if (t in 8.0..26.0) ((sin(2 * PI * 180 * t) + .6 * sin(2 * PI * 360 * t) + .4 * sin(2 * PI * 900 * t)) * .06 * (1 + .15 * sin(2 * PI * 5.2 * t))).toFloat() else 0f }; val q = Karistirici(); val z = calistir(q, m, o, { it in 4.0..34.0 }); val y = z.kon.slice(blok(8.2) until blok(26.0)).count { it } * 100 / (blok(26.0) - blok(8.2)); de(y > 97, "18 saniye nefessiz okuyuşta müzik kısık kaldı: %$y") }
  println("\n-- Oda gürültüsü artınca"); run { val r = Random(3); val o = FloatArray(SR * 40) { if (it > SR * 8) ((r.nextDouble() - .5) * 2 * 1.73 * .012).toFloat() else 0f }; val q = Karistirici(); val z = calistir(q, m, o, { it in 4.0..38.0 }); val son = z.kon.slice(blok(20.0) until blok(38.0)).count { it } * 100 / (blok(38.0) - blok(20.0)); de(son < 5, "vantilatör sesi konuşma sanılmıyor (uyum sonrası): %$son") }
  println("\n-- Kapalı mikrofon"); run { val q = Karistirici(); val sus = FloatArray(m.size); val z = calistir(q, sus, yerlestir(40.0, kon, listOf(0.0 to 40.0)), { false }); de(rms(z.cik, 0, z.cik.size) == 0.0, "mikrofon kapalıyken yayına tek örnek konuşma gitmedi") }
  println("\n-- Karışan ses"); run { val q = Karistirici(); val sus = FloatArray(m.size); val z = calistir(q, sus, yerlestir(40.0, kon, listOf(8.0 to 16.0)), { it in 4.0..20.0 }); val c = db(rms(z.cik, SR * 9, SR * 15)); val ar = db(rms(z.cik, SR * 5, (SR * 7.5).toInt())); de(c > -22 && ar < -50, "yayındaki konuşma ${bir(c)} dB, susarken arka ses ${bir(ar)} dB"); var tp = 0f; for (x in z.cik) tp = max(tp, abs(x)); de(tp < .99, "taşma yok, tepe ${bir(db(tp.toDouble()))} dB")
    val t0 = (8.0 * SR).toInt(); val ilkHece = db(rms(z.cik, t0 + 3072, t0 + 3072 + SR / 10)); de(ilkHece > -32, "ilk hece kesilmedi: ${bir(ilkHece)} dB") }
  println("\n-- Ses dengeleme: konuşan ne kadar yüksek konuşursa konuşsun")
  for ((ad, kt2) in listOf("fısıltı" to .12, "alçak" to .35, "normal" to 1.0, "yüksek" to 2.2, "bağırma" to 4.0)) { val q = Karistirici(); q.algi.hassasiyet = 70f; val u = yerlestir(40.0, kon, listOf(6.0 to 38.0), kt2); for (i in u.indices) u[i] = u[i].coerceIn(-1f, 1f); val ton2 = FloatArray(SR * 40) { (.36 * sin(2 * PI * 500 * it / SR)).toFloat() }; val nb = u.size / BLOK; val mus = FloatArray(BLOK * 2); val ses = FloatArray(BLOK); val bos = FloatArray(BLOK * 2); val c = FloatArray(BLOK * 2); q.baslat(); q.konus = true; q.mikSifirla(); var vt = 0f; var g2 = 0.0; var gs = 0; val ton3 = ArrayList<Double>()
    for (b in 0 until nb) { for (i in 0 until BLOK) { mus[i * 2] = ton2[b * BLOK + i]; mus[i * 2 + 1] = mus[i * 2]; ses[i] = u[b * BLOK + i] }; q.mikrofon.tepe = 0f; q.isle(mus, true, ses, true, bos, bos, null, c); val t = b * BLOK / SR.toDouble(); if (t > 12) { vt = max(vt, q.mikrofon.tepe); var si = 0.0; var co = 0.0; var e = 0.0; for (i in 0 until BLOK) { val w = 2 * PI * 500 * (b * BLOK + i) / SR; si += c[i * 2] * sin(w); co += c[i * 2] * cos(w); e += c[i * 2] * c[i * 2] }; ton3.add(db(sqrt(si * si + co * co) * 2 / BLOK / sqrt(2.0))); if (q.algi.konusma) { g2 += e / BLOK; gs++ } } }
    ton3.sort(); val alt = ton3[ton3.size / 14]; val orta = ton3[ton3.size / 2]; val sd = 10 * log10(g2 / max(1, gs)); de(sd in -23.0..-13.0, "$ad: yayındaki ses ${bir(sd)} dB, tepe ${bir(db(vt.toDouble()))} dB"); de(orta - alt < 3.5, "$ad: sesin yüksekliği müziği aşağı çekmiyor, orta ${bir(orta)} en düşük ${bir(alt)} dB") }
  println("\nSONUC: ${if (kaldi == 0) "hepsi geçti" else "$kaldi madde kaldı"}"); kotlin.system.exitProcess(if (kaldi == 0) 0 else 1)
}
