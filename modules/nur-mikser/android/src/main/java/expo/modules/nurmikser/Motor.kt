@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package expo.modules.nurmikser

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioAttributes as PAttr
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.NoiseSuppressor
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.exoplayer.audio.TeeAudioProcessor
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/** Bir ses kanalı: açık mı, kaydırıcısı kaçta, son ölçülen tepe değeri. */
class Kanal(@Volatile var acik: Boolean, @Volatile var ses: Float) { @Volatile var tepe = 0f; var g = 0f }

/**
 * Yayın mikseri. Müzik, mikrofon, uyarı, ortam ve efekt ayrı kanallarda işlenir, tek yayına karıştırılır.
 * Mikrofon ve ortam kanalı kapalıyken kayıt cihazı hiç açık değildir; yayına mikrofon verisi ulaşamaz.
 */
@SuppressLint("StaticFieldLeak")
object Motor {
  val muzik = Kanal(true, 75f); val mikrofon = Kanal(true, 80f); val uyari = Kanal(true, 60f); val ortam = Kanal(false, 50f); val efekt = Kanal(true, 40f)
  val kanallar = mapOf("muzik" to muzik, "mikrofon" to mikrofon, "uyari" to uyari, "ortam" to ortam, "efekt" to efekt)
  @Volatile var konus = false; private set
  @Volatile var kisAcik = true
  @Volatile var kisSeviye = 20f
  @Volatile var yanki = 0f
  @Volatile var kapi = true
  @Volatile var otoSes = true
  @Volatile var yerel = 80f
  @Volatile private var gurultu = true
  @Volatile private var yankiEngel = true
  @Volatile var calisiyor = false; private set
  @Volatile var olay: ((String, Map<String, Any?>) -> Unit)? = null
  @Volatile var baslik = "Yayın masası"
  private lateinit var ctx: Context
  private var isp: Thread? = null
  private val ana = Handler(Looper.getMainLooper())
  private val mikIs = Executors.newSingleThreadExecutor()
  private var yayin: YayinKodlayici? = null
  private var kayit: KayitKodlayici? = null
  @Volatile private var kayitBas = 0L
  fun bildir(ad: String, veri: Map<String, Any?>) { try { olay?.invoke(ad, veri) } catch (_: Throwable) {} }

  // ---- Başlat, durdur ---------------------------------------------------
  @Synchronized fun basla(c: Context) {
    ctx = c.applicationContext; if (calisiyor) return
    calisiyor = true; konus = false; anlik = muzik.ses; kis = 0f
    MikserServisi.baslat(ctx)
    isp = Thread({ dongu() }, "nur-mikser").apply { start() }
  }
  @Synchronized fun durdur() {
    if (!calisiyor) return
    konus = false; ortam.acik = false; yayinDurdur(); kayitDurdur(); calisiyor = false
    isp?.join(1500); isp = null; mikDenetle(); ana.post { calar?.release(); calar = null; caliyor = false }; halka.bosalt(); kisa.sus(); kisaUyari.sus()
    MikserServisi.durdur(ctx)
  }
  fun yayinBasla(bit: Int) { yayinDurdur(); val k = File(ctx.cacheDir, "nur-yayin").apply { mkdirs(); listFiles()?.forEach { it.delete() } }; yayin = YayinKodlayici(bit, k).apply { basla() } }
  fun yayinDurdur() { val y = yayin; yayin = null; y?.kapat() }
  fun kayitBasla(bit: Int): String { kayitDurdur(); val f = File(File(ctx.cacheDir, "nur-kayit").apply { mkdirs() }, "kayit-${System.currentTimeMillis()}.m4a"); kayit = KayitKodlayici(bit, f).apply { basla() }; kayitBas = SystemClock.elapsedRealtime(); return f.absolutePath }
  fun kayitDurdur(): String? { val k = kayit ?: return null; kayit = null; kayitBas = 0L; k.kapat(); return if (k.hata == null && k.dosya.length() > 0) k.dosya.absolutePath else null }

  // ---- Mikrofon ---------------------------------------------------------
  @Volatile private var mik: AudioRecord? = null
  private var ns: NoiseSuppressor? = null; private var aec: AcousticEchoCanceler? = null
  @Volatile private var mikSifirla = false
  fun konusAyar(ac: Boolean) { konus = ac; if (ac) sonSes = SystemClock.elapsedRealtime() + 900; mikDenetle(); MikserServisi.tazele(ctx) }
  /** Tek dokunuşla: mikrofon ve ortam aynı anda, geçiş beklemeden kesilir. */
  fun acilSessiz() { acil = true; konus = false; ortam.acik = false; mikDenetle(); MikserServisi.tazele(ctx); bildir("durum", mapOf("neden" to "acil")) }
  fun mikAyar(g: Boolean, y: Boolean) { if (g == gurultu && y == yankiEngel) return; gurultu = g; yankiEngel = y; mikIs.execute { mikKapat(); mikAcGerekirse() } }
  fun ortamAyar() = mikDenetle()
  private fun mikDenetle() { mikIs.execute { if (konus || ortam.acik) mikAcGerekirse() else mikKapat() } }
  private fun mikKapat() { val r = mik ?: return; mik = null; try { r.stop() } catch (_: Exception) {}; try { ns?.release(); aec?.release() } catch (_: Exception) {}; ns = null; aec = null; r.release() }
  @SuppressLint("MissingPermission")
  private fun mikAcGerekirse() {
    if (mik != null || !calisiyor || !(konus || ortam.acik)) return
    MikserServisi.tazele(ctx, true)
    val sira = if (gurultu || yankiEngel) intArrayOf(MediaRecorder.AudioSource.VOICE_COMMUNICATION, MediaRecorder.AudioSource.MIC) else intArrayOf(MediaRecorder.AudioSource.MIC, MediaRecorder.AudioSource.VOICE_RECOGNITION)
    val enAz = AudioRecord.getMinBufferSize(SR, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT); var neden = "bilinmiyor"
    for (deneme in 0 until 2) {
      for (k in sira) try {
        val r = AudioRecord(k, SR, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, max(enAz * 2, SR / 2))
        if (r.state != AudioRecord.STATE_INITIALIZED) { r.release(); neden = "hazırlanamadı"; continue }
        if (gurultu && NoiseSuppressor.isAvailable()) ns = NoiseSuppressor.create(r.audioSessionId)?.apply { enabled = true }
        if (yankiEngel && AcousticEchoCanceler.isAvailable()) aec = AcousticEchoCanceler.create(r.audioSessionId)?.apply { enabled = true }
        r.startRecording()
        if (r.recordingState != AudioRecord.RECORDSTATE_RECORDING) { r.release(); neden = "başka uygulama kullanıyor"; continue }
        mikSifirla = true; mik = r; bildir("mikrofon", mapOf("acik" to true)); return
      } catch (e: Exception) { neden = e.message ?: e.javaClass.simpleName }
      Thread.sleep(250)
    }
    konus = false; ortam.acik = false; MikserServisi.tazele(ctx); bildir("mikrofon", mapOf("acik" to false, "hata" to neden))
  }

  // ---- Müzik ------------------------------------------------------------
  private val halka = Halka(SR * 3)
  private var calar: ExoPlayer? = null
  @Volatile private var caliyor = false
  @Volatile private var konum = 0L
  @Volatile private var sure = 0L
  private val dinleyen = object : TeeAudioProcessor.AudioBufferSink {
    private var sr = SR; private var kan = 2; private var kod = C.ENCODING_PCM_16BIT; private var faz = 0.0; private var oL = 0f; private var oR = 0f; private var cikan = FloatArray(16384)
    override fun flush(sampleRateHz: Int, channelCount: Int, encoding: Int) { sr = sampleRateHz; kan = channelCount; kod = encoding; faz = 0.0 }
    override fun handleBuffer(buffer: ByteBuffer) {
      if (sr <= 0 || kan <= 0) return
      val b = buffer.order(ByteOrder.nativeOrder()); val kayan = kod == C.ENCODING_PCM_FLOAT; if (!kayan && kod != C.ENCODING_PCM_16BIT) return
      val n = b.remaining() / (kan * if (kayan) 4 else 2); val p0 = b.position(); val adim = sr.toDouble() / SR; val gerek = ((n / adim).toInt() + 4) * 2; if (cikan.size < gerek) cikan = FloatArray(gerek * 2)
      fun al(i: Int, k: Int): Float { val j = i * kan + min(k, kan - 1); return if (kayan) b.getFloat(p0 + j * 4) else b.getShort(p0 + j * 2) / 32768f }
      var o = 0; var x = faz // x: önceki parçanın son örneğine göre konum
      while (x < n) {
        val i = x.toInt(); val t = (x - i).toFloat(); val aL = if (i == 0) oL else al(i - 1, 0); val aR = if (i == 0) oR else al(i - 1, 1); val bL = al(i, 0); val bR = al(i, 1)
        cikan[o++] = aL + (bL - aL) * t; cikan[o++] = aR + (bR - aR) * t; x += adim
      }
      if (n > 0) { oL = al(n - 1, 0); oR = al(n - 1, 1) }; faz = x - n
      halka.yaz(cikan, o / 2)
    }
  }
  private fun kur(): ExoPlayer {
    val f = object : DefaultRenderersFactory(ctx) {
      override fun buildAudioSink(context: Context, enableFloatOutput: Boolean, enableAudioTrackPlaybackParams: Boolean): AudioSink? =
        DefaultAudioSink.Builder(context).setAudioProcessors(arrayOf<AudioProcessor>(TeeAudioProcessor(dinleyen))).build()
    }
    val p = ExoPlayer.Builder(ctx, f).build()
    p.setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true)
    p.setWakeMode(C.WAKE_MODE_NETWORK)
    p.addListener(object : Player.Listener {
      override fun onIsPlayingChanged(isPlaying: Boolean) { caliyor = isPlaying; bildir("parca", mapOf("durum" to if (isPlaying) "caliyor" else "durdu")) }
      override fun onPlaybackStateChanged(playbackState: Int) { if (playbackState == Player.STATE_ENDED) bildir("parca", mapOf("durum" to "bitti")) else if (playbackState == Player.STATE_BUFFERING) bildir("parca", mapOf("durum" to "yukleniyor")) }
      override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) { if (reason == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO) { while (p.currentMediaItemIndex > 0) p.removeMediaItem(0); bildir("parca", mapOf("durum" to "gecti", "kimlik" to mediaItem?.mediaId)) } }
      override fun onPlayerError(error: PlaybackException) { bildir("parca", mapOf("durum" to "hata", "mesaj" to (error.message ?: error.errorCodeName), "kimlik" to p.currentMediaItem?.mediaId)) }
    })
    calar = p; return p
  }
  private fun oge(url: String, kimlik: String) = MediaItem.Builder().setUri(url).setMediaId(kimlik).build()
  fun cal(url: String, kimlik: String, konumMs: Long) = ana.post { val p = calar ?: kur(); halka.bosalt(); p.setMediaItem(oge(url, kimlik), konumMs); p.prepare(); p.play() }
  /** Sıradaki parçayı önceden hazırlar; arada boşluk kalmaz. */
  fun sonraki(url: String?, kimlik: String?) = ana.post { val p = calar ?: return@post; while (p.mediaItemCount > p.currentMediaItemIndex + 1) p.removeMediaItem(p.mediaItemCount - 1); if (url != null && kimlik != null) p.addMediaItem(oge(url, kimlik)) }
  fun oynat(ac: Boolean) = ana.post { calar?.let { if (ac) { if (it.playbackState == Player.STATE_IDLE) it.prepare(); it.play() } else it.pause() } }
  fun git(ms: Long) = ana.post { calar?.seekTo(ms); halka.bosalt() }
  fun sus() = ana.post { calar?.stop(); calar?.clearMediaItems(); halka.bosalt(); konum = 0; sure = 0 }

  // ---- Kısa sesler ------------------------------------------------------
  private val kisa = KisaCalar(); private val kisaUyari = KisaCalar(); private val bellek = HashMap<Int, FloatArray>()
  private val sesler = mapOf("gecis" to R.raw.efekt_gecis, "ney" to R.raw.efekt_ney, "kudum" to R.raw.efekt_kudum, "su" to R.raw.efekt_su, "kus" to R.raw.efekt_kus, "mesaj" to R.raw.uyari_mesaj, "istek" to R.raw.uyari_istek)
  private fun yukle(id: Int): FloatArray = synchronized(bellek) { bellek.getOrPut(id) { val b = ctx.resources.openRawResource(id).use { it.readBytes() }; val s = ByteBuffer.wrap(b, 44, b.size - 44).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer(); FloatArray(s.remaining()) { i -> s.get(i) / 32768f } } }
  fun efektCal(ad: String) { val id = sesler[ad] ?: return; if (ad == "mesaj" || ad == "istek") { if (uyari.acik) kisaUyari.cal(yukle(id)) } else kisa.cal(yukle(id)) }
  fun efektSus() = kisa.sus()

  // ---- Karıştırma -------------------------------------------------------
  @Volatile private var acil = false
  @Volatile private var sonSes = 0L
  @Volatile var konusuyor = false; private set
  /** Müziğin şu an yayına gittiği yüzde (konuşurken kısılmış hâli). */
  @Volatile var anlik = 75f; private set
  private var kis = 0f
  @Volatile private var kulaklik = false

  private fun izAc(): AudioTrack {
    val enAz = AudioTrack.getMinBufferSize(SR, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT)
    return AudioTrack.Builder().setAudioAttributes(PAttr.Builder().setUsage(PAttr.USAGE_MEDIA).setContentType(PAttr.CONTENT_TYPE_MUSIC).build())
      .setAudioFormat(AudioFormat.Builder().setSampleRate(SR).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
      .setBufferSizeInBytes(max(enAz, BLOK * 4 * 4)).setTransferMode(AudioTrack.MODE_STREAM).build().apply { play() }
  }
  private fun dongu() {
    Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO)
    var iz: AudioTrack? = try { izAc() } catch (e: Exception) { null }
    val mus = FloatArray(BLOK * 2); val ses = FloatArray(BLOK); val ef = FloatArray(BLOK * 2); val uy = FloatArray(BLOK * 2); val cik = FloatArray(BLOK * 2); val yer = ShortArray(BLOK * 2); val ham = ShortArray(8192)
    val tek = TekHalka(SR); val yg = YuksekGecis(); val yn = Yanki(); val sn = Sinirlayici(); val am = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    var akiyor = false; var taban = .004f; var agc = 2f; var vg = 0f; var say = 0L; var cikTepe = 0f; val sure1 = BLOK * 1000000000L / SR; var beklenen = System.nanoTime(); var yokla = 0L
    var ariza = 0
    while (calisiyor) try {
      // Müzik
      if (!akiyor && halka.sayi >= BLOK * 4) akiyor = true
      if (akiyor && (caliyor || muzik.g > .0005f)) { if (halka.oku(mus, BLOK) < BLOK) akiyor = false } else java.util.Arrays.fill(mus, 0f)
      // Mikrofon: kayıt cihazı kapalıysa burada veri yoktur
      val r = mik; var mikVar = false
      if (r != null) {
        if (mikSifirla) { mikSifirla = false; tek.bosalt(); vg = 0f }
        try { while (true) { val n = r.read(ham, 0, ham.size, AudioRecord.READ_NON_BLOCKING); if (n <= 0) break; tek.yaz(ham, n); if (n < ham.size) break } } catch (_: Exception) {}
        if (tek.sayi > BLOK * 12) tek.birak(BLOK * 4)
        mikVar = tek.oku(ses, BLOK)
      }
      if (!mikVar) java.util.Arrays.fill(ses, 0f)
      var top = 0f; if (mikVar) for (i in 0 until BLOK) { val x = yg.isle(ses[i]); ses[i] = x; top += x * x }
      val rms = sqrt(top / BLOK); val simdi = SystemClock.elapsedRealtime()
      if (mikVar) {
        val esik = max(.006f, taban * 3.2f); val konusma = rms > esik
        // Ortam gürültüsünü öğrenir. Uzun, kesintisiz okuyuşu gürültü sanmasın diye ses varken çok yavaş yükselir.
        taban = if (rms < taban) taban * .9f + rms * .1f else min(.03f, taban + (rms - taban) * (if (konusma) .0004f else .002f))
        if (konusma) { if (simdi > sonSes) sonSes = simdi; if (otoSes) agc += (((.13f / rms).coerceIn(1f, 6f)) - agc) * .02f else agc = 1f }
      }
      konusuyor = konus && mik != null && simdi - sonSes < 1600
      // Konuşurken müziği kıs: hızlı iner, yavaş ve yumuşak döner
      val kisHedef = if (kisAcik && konusuyor) 1f else 0f
      kis = if (kisHedef > kis) min(1f, kis + BLOK / (SR * .45f)) else max(0f, kis - BLOK / (SR * 1.25f))
      val eg = kis * kis * (3 - 2 * kis); anlik = muzik.ses + (min(muzik.ses, kisSeviye) - muzik.ses) * eg
      // Kazançlar
      val hM = if (muzik.acik && caliyor) kazanc(anlik) else 0f; val hU = if (uyari.acik) kazanc(uyari.ses) else 0f; val hE = if (efekt.acik) kazanc(efekt.ses) else 0f
      val or = if (ortam.acik) kazanc(ortam.ses) * 1.6f else 0f; val ko = if (konus && mikrofon.acik) kazanc(mikrofon.ses) * agc * 1.35f else 0f
      val hV = if (!mikVar) 0f else max(or, if (!kapi || simdi - sonSes < 420) ko else ko * .1f)
      if (acil) { acil = false; vg = 0f; tek.bosalt(); java.util.Arrays.fill(ses, 0f) }
      kisa.doldur(ef, BLOK); kisaUyari.doldur(uy, BLOK)
      val yk = yanki / 100f; val m0 = muzik.g; val u0 = uyari.g; val e0 = efekt.g; val v0 = vg; val vHiz = if (hV > vg) .55f else .12f; vg += (hV - vg) * vHiz; muzik.g += (hM - muzik.g) * .45f; uyari.g += (hU - uyari.g) * .5f; efekt.g += (hE - efekt.g) * .5f
      if (hM == 0f && muzik.g < .0005f) muzik.g = 0f
      var tM = 0f; var tV = 0f; var tU = 0f; var tE = 0f
      for (i in 0 until BLOK) {
        val k = (i + 1f) / BLOK; val mg = m0 + (muzik.g - m0) * k; val v = ses[i] * (v0 + (vg - v0) * k); val ug = u0 + (uyari.g - u0) * k; val fg = e0 + (efekt.g - e0) * k
        val mL = mus[i * 2] * mg; val mR = mus[i * 2 + 1] * mg; val u1 = uy[i * 2] * ug; val f1 = ef[i * 2] * fg
        if (yk > 0f) yn.isle(v)
        cik[i * 2] = mL + v + u1 + f1 + if (yk > 0f) yn.l * yk else 0f; cik[i * 2 + 1] = mR + v + u1 + f1 + if (yk > 0f) yn.r * yk else 0f
        tM = max(tM, max(abs(mL), abs(mR))); tV = max(tV, abs(v)); tU = max(tU, abs(u1)); tE = max(tE, abs(f1))
        yer[i * 2] = ((u1 + f1).coerceIn(-1f, 1f) * 32000 * (yerel / 100f)).toInt().toShort(); yer[i * 2 + 1] = yer[i * 2]
      }
      muzik.tepe = max(muzik.tepe, tM); uyari.tepe = max(uyari.tepe, tU); efekt.tepe = max(efekt.tepe, tE); if (konusuyor || !ortam.acik) mikrofon.tepe = max(mikrofon.tepe, tV) else ortam.tepe = max(ortam.tepe, tV)
      cikTepe = max(cikTepe, sn.isle(cik, BLOK))
      val y = yayin; val ky = kayit
      if (y != null || ky != null) { val p = ShortArray(BLOK * 2); for (i in p.indices) p[i] = (cik[i] * 32767f).toInt().toShort(); y?.ver(p); ky?.ver(p) }
      // Ölçüm: saniyede yaklaşık 11 kez
      if (++say % 4 == 0L) {
        if (simdi - yokla > 1000) { yokla = simdi; kulaklik = kulaklikVar(am); if (konus && am.mode != AudioManager.MODE_NORMAL) { konus = false; mikDenetle(); bildir("durum", mapOf("neden" to "arama")) } }
        bildir("olcu", mapOf("m" to muzik.tepe, "v" to mikrofon.tepe, "u" to uyari.tepe, "o" to ortam.tepe, "e" to efekt.tepe, "c" to cikTepe, "anlik" to anlik, "konus" to konus, "acikMik" to (mik != null), "konusuyor" to konusuyor, "caliyor" to caliyor, "konum" to konum, "sure" to sure, "kulaklik" to kulaklik, "kayit" to if (kayitBas > 0) simdi - kayitBas else 0L))
        muzik.tepe = 0f; mikrofon.tepe = 0f; uyari.tepe = 0f; ortam.tepe = 0f; efekt.tepe = 0f; cikTepe = 0f
        ana.post { calar?.let { konum = it.currentPosition; sure = if (it.duration == C.TIME_UNSET) 0 else it.duration; it.volume = (kazanc(anlik) * (yerel / 100f) * (if (muzik.acik) 1f else 0f) * (if (konus && !kulaklik) .3f else 1f)).coerceIn(0f, 1f) } }
      }
      // Saat: ses kartı bekletir; kart yoksa ya da bozulduysa süreyle bekle
      val w = try { iz?.write(yer, 0, yer.size, AudioTrack.WRITE_BLOCKING) ?: -1 } catch (_: Exception) { -1 }
      if (w < 0) { try { iz?.release() } catch (_: Exception) {}; iz = if (say % 40 == 0L) try { izAc() } catch (_: Exception) { null } else null }
      beklenen += sure1; val fark = beklenen - System.nanoTime(); if (fark > 120_000_000L) Thread.sleep((fark - 120_000_000L) / 1_000_000L + 1) else if (fark < -600_000_000L) beklenen = System.nanoTime()
    } catch (e: Throwable) { if (++ariza % 40 == 1) bildir("hata", mapOf("nerede" to "mikser", "mesaj" to (e.message ?: e.javaClass.simpleName))); Thread.sleep(20) }
    try { iz?.release() } catch (_: Exception) {}
  }
  private fun kulaklikVar(am: AudioManager) = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any { it.type in intArrayOf(AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_USB_HEADSET, 26 /* BLE_HEADSET */) }
}
