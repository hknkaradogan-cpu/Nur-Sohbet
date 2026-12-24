@file:androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)

package expo.modules.nurmikser

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes as PAttr
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioPlaybackCaptureConfiguration
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.NoiseSuppressor
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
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
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

/**
 * Yayın mikseri. Müzik, mikrofon, uyarı, ortam ve efekt ayrı kanallarda işlenir, tek yayına karıştırılır (hesabı [Karistirici] yapar).
 * Mikrofon ve ortam kanalı kapalıyken kayıt cihazı hiç açık değildir; yayına mikrofon verisi ulaşamaz.
 * Müzik yayının parçasıdır: telefonda başka bir uygulama ses çalsa, arama gelse ya da mikrofon açılsa da durmaz, yalnızca telefondaki duyulan sesi susar.
 */
@SuppressLint("StaticFieldLeak")
object Motor {
  val k = Karistirici()
  val konus get() = k.konus
  @Volatile var yerel = 80f
  @Volatile private var gurultu = true
  @Volatile private var yankiEngel = true
  @Volatile var calisiyor = false; private set
  @Volatile var olay: ((String, Map<String, Any?>) -> Unit)? = null
  @Volatile var baslik = "Yayın masası"
  @Volatile var parcaAd = ""
  private lateinit var ctx: Context
  private val am by lazy { ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager }
  private var isp: Thread? = null
  private val ana = Handler(Looper.getMainLooper())
  private val mikIs = Executors.newSingleThreadExecutor()
  private var yayin: YayinKodlayici? = null
  private var kayit: KayitKodlayici? = null
  val yayinda get() = yayin != null
  @Volatile private var kayitBas = 0L
  fun bildir(ad: String, veri: Map<String, Any?>) { try { olay?.invoke(ad, veri) } catch (_: Throwable) {} }

  // ---- Başlat, durdur ---------------------------------------------------
  @Synchronized fun basla(c: Context) {
    ctx = c.applicationContext; if (calisiyor) return
    calisiyor = true; k.konus = false; k.baslat()
    MikserServisi.baslat(ctx)
    isp = Thread({ dongu() }, "nur-mikser").apply { start() }
  }
  @Synchronized fun durdur() {
    if (!calisiyor) return
    k.konus = false; k.ortam.acik = false; uygulamaKapat(null); yayinDurdur(); kayitDurdur(); calisiyor = false
    isp?.join(1500); isp = null; mikDenetle(); odakBirak(); ana.post { calar?.release(); calar = null; caliyor = false; yukleniyor = false }; halka.bosalt(); kisa.sus(); kisaUyari.sus()
    MikserServisi.durdur(ctx)
  }
  fun yayinBasla(bit: Int, dilimMs: Int) { yayinDurdur(); val f = File(ctx.cacheDir, "nur-yayin").apply { mkdirs(); listFiles()?.forEach { it.delete() } }; yayin = YayinKodlayici(bit, f, dilimMs).apply { basla() }; Tani.yayinda(ctx, true); MikserServisi.tazele(ctx) }
  fun yayinDurdur() { val y = yayin; yayin = null; y?.kapat(); if (y != null) { Tani.yayinda(ctx, false); MikserServisi.tazele(ctx) } }
  fun kayitBasla(bit: Int): String { kayitDurdur(); val f = File(File(ctx.cacheDir, "nur-kayit").apply { mkdirs() }, "kayit-${System.currentTimeMillis()}.m4a"); kayit = KayitKodlayici(bit, f).apply { basla() }; kayitBas = SystemClock.elapsedRealtime(); return f.absolutePath }
  fun kayitDurdur(): String? { val x = kayit ?: return null; kayit = null; kayitBas = 0L; x.kapat(); return if (x.hata == null && x.dosya.length() > 0) x.dosya.absolutePath else null }

  // ---- Mikrofon ---------------------------------------------------------
  @Volatile private var mik: AudioRecord? = null
  private var ns: NoiseSuppressor? = null; private var aec: AcousticEchoCanceler? = null
  @Volatile private var mikSifirla = false
  fun konusAyar(ac: Boolean) { k.konus = ac; mikDenetle(); MikserServisi.tazele(ctx) }
  /** Tek dokunuşla: mikrofon ve ortam aynı anda, geçiş beklemeden kesilir. */
  fun acilSessiz() { k.acilSustur(); k.konus = false; k.ortam.acik = false; mikDenetle(); MikserServisi.tazele(ctx); bildir("durum", mapOf("neden" to "acil")) }
  fun mikAyar(g: Boolean, y: Boolean) { if (g == gurultu && y == yankiEngel) return; gurultu = g; yankiEngel = y; mikIs.execute { mikKapat(); mikAcGerekirse() } }
  fun ortamAyar() = mikDenetle()
  private fun mikDenetle() { mikIs.execute { if (konus || k.ortam.acik) mikAcGerekirse() else mikKapat() } }
  private fun mikKapat() { val r = mik ?: return; mik = null; try { r.stop() } catch (_: Exception) {}; try { ns?.release(); aec?.release() } catch (_: Exception) {}; ns = null; aec = null; r.release() }
  @SuppressLint("MissingPermission")
  private fun mikAcGerekirse() {
    if (mik != null || !calisiyor || !(konus || k.ortam.acik)) return
    MikserServisi.tazele(ctx, true)
    val sira = if (gurultu || yankiEngel) intArrayOf(MediaRecorder.AudioSource.VOICE_COMMUNICATION, MediaRecorder.AudioSource.MIC) else intArrayOf(MediaRecorder.AudioSource.MIC, MediaRecorder.AudioSource.VOICE_RECOGNITION)
    val enAz = AudioRecord.getMinBufferSize(SR, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT); var neden = "bilinmiyor"
    for (deneme in 0 until 2) {
      for (kaynak in sira) try {
        val r = AudioRecord(kaynak, SR, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, max(enAz * 2, SR / 2))
        if (r.state != AudioRecord.STATE_INITIALIZED) { r.release(); neden = "hazırlanamadı"; continue }
        if (gurultu && NoiseSuppressor.isAvailable()) ns = NoiseSuppressor.create(r.audioSessionId)?.apply { enabled = true }
        if (yankiEngel && AcousticEchoCanceler.isAvailable()) aec = AcousticEchoCanceler.create(r.audioSessionId)?.apply { enabled = true }
        r.startRecording()
        if (r.recordingState != AudioRecord.RECORDSTATE_RECORDING) { r.release(); neden = "başka uygulama kullanıyor"; continue }
        mikSifirla = true; mik = r; bildir("mikrofon", mapOf("acik" to true)); return
      } catch (e: Exception) { neden = e.message ?: e.javaClass.simpleName }
      Thread.sleep(250)
    }
    k.konus = false; k.ortam.acik = false; MikserServisi.tazele(ctx); bildir("mikrofon", mapOf("acik" to false, "hata" to neden))
  }

  // ---- Başka uygulamanın sesi (Android 10+, AudioPlaybackCapture) --------
  // Yalnızca Android'in ve o uygulamanın izin verdiği ses gelir. Ekran görüntüsü alınmaz, hiçbir ekran kopyası oluşturulmaz.
  @Volatile private var uyg: AudioRecord? = null
  private var izinli: MediaProjection? = null
  private val uygHalka = Halka(SR * 2)
  @Volatile private var uygSes = 0L; @Volatile private var uygBas = 0L
  val uygulamaAcik get() = uyg != null
  private val izinDinle = object : MediaProjection.Callback() { override fun onStop() { uygulamaKapat("sistem") } }
  /** Kullanıcı Android'in onay penceresinde izin verdikten sonra çağrılır. Hata varsa açıklamasını döndürür. */
  @SuppressLint("MissingPermission", "NewApi")
  fun uygulamaAc(kod: Int, veri: Intent): String? {
    if (Build.VERSION.SDK_INT < 29) return "Android 10 gerekir"; if (!calisiyor) return "masa kapalı"; uygulamaKapat(null)
    try {
      if (!MikserServisi.yansimaTuru(ctx, true)) return "servis hazır değil"
      val m = (ctx.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager).getMediaProjection(kod, veri) ?: return "izin alınamadı"
      izinli = m; m.registerCallback(izinDinle, ana)
      val ayar = AudioPlaybackCaptureConfiguration.Builder(m).addMatchingUsage(PAttr.USAGE_MEDIA).addMatchingUsage(PAttr.USAGE_GAME).addMatchingUsage(PAttr.USAGE_UNKNOWN).excludeUid(Process.myUid()).build()
      val r = AudioRecord.Builder().setAudioPlaybackCaptureConfig(ayar).setAudioFormat(AudioFormat.Builder().setSampleRate(SR).setChannelMask(AudioFormat.CHANNEL_IN_STEREO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
        .setBufferSizeInBytes(max(AudioRecord.getMinBufferSize(SR, AudioFormat.CHANNEL_IN_STEREO, AudioFormat.ENCODING_PCM_16BIT) * 2, SR * 2)).build()
      if (r.state != AudioRecord.STATE_INITIALIZED) { r.release(); uygulamaKapat(null); return "hazırlanamadı" }
      r.startRecording(); uygHalka.bosalt(); uygSes = 0L; uygBas = SystemClock.elapsedRealtime(); uyg = r
      odakBirak(); ana.post { calar?.pause() } // çalan uygulama sussun istemiyoruz: ses önceliği ona bırakılır, kendi listemiz bekler
      return null
    } catch (e: Exception) { uygulamaKapat(null); return e.message ?: e.javaClass.simpleName }
  }
  fun uygulamaKapat(neden: String?) {
    val r = uyg; uyg = null; val m = izinli; izinli = null
    if (r != null) { Thread.sleep(40); try { r.stop() } catch (_: Exception) {}; r.release() }
    if (m != null) { try { m.unregisterCallback(izinDinle); m.stop() } catch (_: Exception) {} }
    if (r != null || m != null) { sesiGeriAc(); if (calisiyor) MikserServisi.yansimaTuru(ctx, false); if (r != null) bildir("uygulama", mapOf("acik" to false, "neden" to neden)) }
  }
  /** kapali, geliyor (ses var), bekliyor (çalan uygulama yok), izinsiz (bir uygulama çalıyor ama sesini paylaşmıyor). */
  private fun uygDurum(simdi: Long) = when { uyg == null -> "kapali"; simdi - uygSes < 3000 -> "geliyor"; simdi - max(uygSes, uygBas) < 5000 -> "bekliyor"; baskaCaliyor() -> "izinsiz"; else -> "bekliyor" }
  /** Telefonda bizden başka müzik, video ya da oyun sesi çalan var mı? */
  private fun baskaCaliyor(): Boolean = if (Build.VERSION.SDK_INT < 26) false else try {
    am.activePlaybackConfigurations.count { it.audioAttributes.usage in intArrayOf(PAttr.USAGE_MEDIA, PAttr.USAGE_GAME, PAttr.USAGE_UNKNOWN) } > (if (izVar) 1 else 0) + (if (caliyor) 1 else 0)
  } catch (_: Exception) { false }

  // ---- Hoparlör ve ses önceliği ------------------------------------------
  /** Kulaklık yokken mikrofon açılınca, yakalanan uygulamanın telefondaki sesi kısılır ki mikrofona dolmasın. Yayına giden ses değişmez. */
  private var eskiSes = -1; private var kisikSes = -1
  private fun hoparlorDenetle() {
    try {
      val gerek = uyg != null && konus && !kulaklik; val s = am.getStreamVolume(AudioManager.STREAM_MUSIC)
      if (gerek && eskiSes < 0) { val h = max(1, (am.getStreamMaxVolume(AudioManager.STREAM_MUSIC) * .2f).toInt()); if (s > h) { eskiSes = s; kisikSes = h; am.setStreamVolume(AudioManager.STREAM_MUSIC, h, 0) } }
      else if (!gerek) sesiGeriAc()
    } catch (_: Exception) {}
  }
  private fun sesiGeriAc() { if (eskiSes < 0) return; try { if (am.getStreamVolume(AudioManager.STREAM_MUSIC) == kisikSes) am.setStreamVolume(AudioManager.STREAM_MUSIC, eskiSes, 0) } catch (_: Exception) {}; eskiSes = -1 }
  /**
   * Ses önceliği (audio focus). Konsolun müziği başlarken istenir ki telefondaki öteki müzik sussun.
   * Başka bir uygulama önceliği alırsa yayındaki müzik SÜRER; yalnızca bu telefondan duyulan sesi kısılır.
   */
  @Volatile private var odakKat = 1f; @Volatile private var odakYok = false; private var odakYokBas = 0L
  private var odakIst: AudioFocusRequest? = null
  private val odakDinle = AudioManager.OnAudioFocusChangeListener { d ->
    odakKat = when (d) { AudioManager.AUDIOFOCUS_LOSS, AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> 0f; AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> .3f; else -> 1f }
    odakYok = d == AudioManager.AUDIOFOCUS_LOSS; if (odakYok) odakYokBas = SystemClock.elapsedRealtime(); sesYaz(); bildir("odak", mapOf("var" to (odakKat == 1f)))
  }
  private fun odakAl() {
    if (uyg != null) return
    val s = if (Build.VERSION.SDK_INT >= 26) { val r = odakIst ?: AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(PAttr.Builder().setUsage(PAttr.USAGE_MEDIA).setContentType(PAttr.CONTENT_TYPE_MUSIC).build()).setWillPauseWhenDucked(false).setOnAudioFocusChangeListener(odakDinle, ana).build().also { odakIst = it }; am.requestAudioFocus(r) }
    else @Suppress("DEPRECATION") am.requestAudioFocus(odakDinle, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
    if (s == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) { val degisti = odakKat != 1f; odakKat = 1f; odakYok = false; if (degisti) bildir("odak", mapOf("var" to true)) }
  }
  private fun odakBirak() { if (Build.VERSION.SDK_INT >= 26) odakIst?.let { am.abandonAudioFocusRequest(it) } else @Suppress("DEPRECATION") am.abandonAudioFocus(odakDinle); odakKat = 1f; odakYok = false }
  @Volatile private var yerelKat = 0f
  /** Yayıncının kendi telefonunda duyduğu müzik. Kulaklık yokken mikrofon açılınca kısılır. */
  private fun sesYaz() { val v = (kazanc(k.anlik) * (yerel / 100f) * (if (k.muzik.acik) 1f else 0f) * (if (konus && !kulaklik) .2f else 1f) * odakKat).coerceIn(0f, 1f); yerelKat = v; calar?.volume = if (v < .0005f && yayin != null) .0005f else v }

  // ---- Müzik ------------------------------------------------------------
  private val halka = Halka(SR * 3)
  private var calar: ExoPlayer? = null
  @Volatile var caliyor = false; private set
  @Volatile private var yukleniyor = false // çalması istendi, veri bekleniyor
  @Volatile private var konum = 0L
  @Volatile private var sure = 0L
  private val dinleyen = object : TeeAudioProcessor.AudioBufferSink {
    private var sr = SR; private var kan = 2; private var kod = C.ENCODING_PCM_16BIT; private var faz = 0.0; private var oL = 0f; private var oR = 0f; private var cikan = FloatArray(16384)
    override fun flush(sampleRateHz: Int, channelCount: Int, encoding: Int) { sr = sampleRateHz; kan = channelCount; kod = encoding; faz = 0.0 }
    override fun handleBuffer(buffer: ByteBuffer) {
      if (sr <= 0 || kan <= 0) return
      val b = buffer.order(ByteOrder.nativeOrder()); val kayan = kod == C.ENCODING_PCM_FLOAT; if (!kayan && kod != C.ENCODING_PCM_16BIT) return
      val n = b.remaining() / (kan * if (kayan) 4 else 2); val p0 = b.position(); val adim = sr.toDouble() / SR; val gerek = ((n / adim).toInt() + 4) * 2; if (cikan.size < gerek) cikan = FloatArray(gerek * 2)
      fun al(i: Int, kn: Int): Float { val j = i * kan + min(kn, kan - 1); return if (kayan) b.getFloat(p0 + j * 4) else b.getShort(p0 + j * 2) / 32768f }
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
    // Ses önceliğini oynatıcı yönetmez: yönetirse başka uygulama ses çıkarınca yayındaki müziği durdurur
    p.setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), false)
    p.setHandleAudioBecomingNoisy(false); p.setWakeMode(C.WAKE_MODE_NETWORK)
    p.addListener(object : Player.Listener {
      override fun onEvents(player: Player, events: Player.Events) { yukleniyor = p.playWhenReady && p.playbackState == Player.STATE_BUFFERING }
      override fun onIsPlayingChanged(isPlaying: Boolean) { caliyor = isPlaying; bildir("parca", mapOf("durum" to if (isPlaying) "caliyor" else if (p.playWhenReady && p.playbackState == Player.STATE_BUFFERING) "yukleniyor" else "durdu")); MikserServisi.tazele(ctx) }
      override fun onPlaybackStateChanged(playbackState: Int) { if (playbackState == Player.STATE_ENDED) bildir("parca", mapOf("durum" to "bitti")) else if (playbackState == Player.STATE_BUFFERING && p.playWhenReady) bildir("parca", mapOf("durum" to "yukleniyor")) }
      override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) { if (reason == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO) { while (p.currentMediaItemIndex > 0) p.removeMediaItem(0); bildir("parca", mapOf("durum" to "gecti", "kimlik" to mediaItem?.mediaId)) } }
      override fun onPlayerError(error: PlaybackException) { bildir("parca", mapOf("durum" to "hata", "mesaj" to (error.message ?: error.errorCodeName), "kimlik" to p.currentMediaItem?.mediaId)) }
    })
    calar = p; return p
  }
  private fun oge(url: String, kimlik: String) = MediaItem.Builder().setUri(url).setMediaId(kimlik).build()
  fun cal(url: String, kimlik: String, konumMs: Long, oynasin: Boolean) = ana.post { val p = calar ?: kur(); halka.bosalt(); if (oynasin) odakAl(); p.setMediaItem(oge(url, kimlik), konumMs); p.prepare(); sesYaz(); p.playWhenReady = oynasin }
  /** Sıradaki parçayı önceden hazırlar; arada boşluk kalmaz. */
  fun sonraki(url: String?, kimlik: String?) = ana.post { val p = calar ?: return@post; while (p.mediaItemCount > p.currentMediaItemIndex + 1) p.removeMediaItem(p.mediaItemCount - 1); if (url != null && kimlik != null) p.addMediaItem(oge(url, kimlik)) }
  fun oynat(ac: Boolean) = ana.post { calar?.let { if (ac) { odakAl(); if (it.playbackState == Player.STATE_IDLE) it.prepare(); it.play() } else it.pause() } }
  fun git(ms: Long) = ana.post { calar?.seekTo(ms); halka.bosalt() }
  fun sus() = ana.post { calar?.stop(); calar?.clearMediaItems(); halka.bosalt(); konum = 0; sure = 0 }

  // ---- Kısa sesler ------------------------------------------------------
  private val kisa = KisaCalar(); private val kisaUyari = KisaCalar(); private val bellek = HashMap<Int, FloatArray>()
  private val sesler = mapOf("gecis" to R.raw.efekt_gecis, "ney" to R.raw.efekt_ney, "kudum" to R.raw.efekt_kudum, "su" to R.raw.efekt_su, "kus" to R.raw.efekt_kus, "mesaj" to R.raw.uyari_mesaj, "istek" to R.raw.uyari_istek)
  private fun yukle(id: Int): FloatArray = synchronized(bellek) { bellek.getOrPut(id) { val b = ctx.resources.openRawResource(id).use { it.readBytes() }; val s = ByteBuffer.wrap(b, 44, b.size - 44).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer(); FloatArray(s.remaining()) { i -> s.get(i) / 32768f } } }
  fun efektCal(ad: String) { val id = sesler[ad] ?: return; if (ad == "mesaj" || ad == "istek") { if (k.uyari.acik) kisaUyari.cal(yukle(id)) } else kisa.cal(yukle(id)) }
  fun efektSus() = kisa.sus()

  // ---- Döngü ------------------------------------------------------------
  // Mikrofon kapalı, müzik de duyulmuyorken bu telefonun hoparlörüne yalnızca sıfır yazılır. Bazı telefonlar (Xiaomi HyperOS)
  // böyle bir uygulamayı ses çıkarmıyor sayıp arkadayken yirmi saniyede dondurur ve yayın kesilir; pil izni bunu önlemez.
  // Yayın ya da kayıt sürerken hoparlöre 20 Hz, tam sesin yüzde biri yazılır: kulak bu kadar pes ve kısık sesi duymaz,
  // telefon hoparlörü de çıkaramaz. Yayına ve kayda gitmez.
  private val diri = IntArray(SR / 20) { (330 * kotlin.math.sin(2 * Math.PI * it / (SR / 20))).toInt() }
  @Volatile private var kulaklik = false
  @Volatile private var izVar = false
  private fun izAc(): AudioTrack {
    val enAz = AudioTrack.getMinBufferSize(SR, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT)
    return AudioTrack.Builder().setAudioAttributes(PAttr.Builder().setUsage(PAttr.USAGE_MEDIA).setContentType(PAttr.CONTENT_TYPE_MUSIC).build())
      .setAudioFormat(AudioFormat.Builder().setSampleRate(SR).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
      .setBufferSizeInBytes(max(enAz, BLOK * 4 * 4)).setTransferMode(AudioTrack.MODE_STREAM).build().apply { play() }
  }
  private fun dongu() {
    Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO)
    var iz: AudioTrack? = try { izAc() } catch (e: Exception) { null }; izVar = iz != null
    val mus = FloatArray(BLOK * 2); val uygB = FloatArray(BLOK * 2); val ses = FloatArray(BLOK); val ef = FloatArray(BLOK * 2); val uy = FloatArray(BLOK * 2); val cik = FloatArray(BLOK * 2); val yerRef = FloatArray(BLOK); val yer = ShortArray(BLOK * 2); val ham = ShortArray(8192); val hamU = ShortArray(16384)
    val tek = TekHalka(SR); var akiyor = false; var uygAkiyor = false; var say = 0L; var cikTepe = 0f; val sure1 = BLOK * 1000000000L / SR; var beklenen = System.nanoTime(); var yokla = 0L; var ariza = 0; var sonTur = 0L; var akisKat = 1f; var algiSon = 0L; var uygYazi = "kapali"; var dn = 0
    while (calisiyor) try {
      val simdi = SystemClock.elapsedRealtime()
      // Telefon uygulamayı arkada dondurduysa döngü saniyelerce uyumuştur: yayıncıya söylenir
      if (sonTur > 0 && simdi - sonTur > 5000) { bildir("dondu", mapOf("ms" to (simdi - sonTur))); beklenen = System.nanoTime() }; sonTur = simdi
      // Müzik yolu: konsolun kendi listesi + izin verilen uygulamanın sesi
      if (!akiyor && halka.sayi >= BLOK * 4) akiyor = true
      if (akiyor && (caliyor || k.muzik.g > .0005f)) { if (halka.oku(mus, BLOK) < BLOK) akiyor = false } else java.util.Arrays.fill(mus, 0f)
      val u = uyg
      if (u != null) {
        try { while (true) { val n = u.read(hamU, 0, hamU.size, AudioRecord.READ_NON_BLOCKING); if (n <= 0) break; if (uygHalka.yazKisa(hamU, n / 2) > .0003f) uygSes = simdi; if (n < hamU.size) break } } catch (_: Exception) {}
        if (!uygAkiyor && uygHalka.sayi >= BLOK * 6) uygAkiyor = true
        if (uygAkiyor) { if (uygHalka.okuUyumlu(uygB, BLOK, BLOK * 6)) for (i in mus.indices) mus[i] += uygB[i] else uygAkiyor = false }
      } else uygAkiyor = false
      // Mikrofon: kayıt cihazı kapalıysa burada veri yoktur
      val r = mik; var mikVar = false
      if (r != null) {
        if (mikSifirla) { mikSifirla = false; tek.bosalt(); k.mikSifirla() }
        try { while (true) { val n = r.read(ham, 0, ham.size, AudioRecord.READ_NON_BLOCKING); if (n <= 0) break; tek.yaz(ham, n); if (n < ham.size) break } } catch (_: Exception) {}
        if (tek.sayi > BLOK * 12) tek.birak(BLOK * 4)
        mikVar = tek.oku(ses, BLOK)
      }
      kisa.doldur(ef, BLOK); kisaUyari.doldur(uy, BLOK)
      // Kulaklık yoksa: o anda hoparlörden çıkan ses. Mikrofona kaçan müzik konuşma sanılmasın diye mikser bunu bilir.
      val hop = mikVar && !kulaklik
      if (hop) { val a = yerelKat * akisKat; val b = (if (uygAkiyor) akisKat else 0f); val c = yerel / 100f * akisKat; for (i in 0 until BLOK) { val x = mus[i * 2] - uygB[i * 2] * (if (uygAkiyor) 1f else 0f); yerRef[i] = x * a + uygB[i * 2] * b + (ef[i * 2] * k.efekt.g + uy[i * 2] * k.uyari.g) * c } }
      cikTepe = max(cikTepe, k.isle(mus, caliyor || uygAkiyor, ses, mikVar, uy, ef, if (hop) yerRef else null, cik)); if (k.algi.konusma) algiSon = simdi
      val ayakta = yayin != null || kayit != null
      for (i in 0 until BLOK) { val x = (((uy[i * 2] * k.uyari.g + ef[i * 2] * k.efekt.g).coerceIn(-1f, 1f) * 32000 * (yerel / 100f)).toInt() + if (ayakta) diri[dn] else 0).toShort(); yer[i * 2] = x; yer[i * 2 + 1] = x; if (++dn == diri.size) dn = 0 }
      val y = yayin; val ky = kayit
      if (y != null || ky != null) { val p = ShortArray(BLOK * 2); for (i in p.indices) p[i] = (cik[i] * 32767f).toInt().toShort(); y?.ver(p); ky?.ver(p) }
      // Ölçüm: saniyede yaklaşık 11 kez
      if (++say % 4 == 0L) {
        if (simdi - yokla > 1000) {
          yokla = simdi; kulaklik = kulaklikVar(); akisKat = akisDuzeyi(); hoparlorDenetle(); uygYazi = uygDurum(simdi)
          if (konus && am.mode != AudioManager.MODE_NORMAL) { k.konus = false; mikDenetle(); MikserServisi.tazele(ctx); bildir("durum", mapOf("neden" to "arama")) }
          if (odakYok && caliyor && simdi - odakYokBas > 3000 && !baskaCaliyor()) ana.post { odakAl(); sesYaz() } // öteki uygulama sustu: müzik telefondan yine duyulur
        }
        bildir("olcu", mapOf("m" to k.muzik.tepe, "v" to k.mikrofon.tepe, "u" to k.uyari.tepe, "o" to k.ortam.tepe, "e" to k.efekt.tepe, "c" to cikTepe, "anlik" to k.anlik, "konus" to konus, "acikMik" to (mik != null), "konusuyor" to k.konusuyor, "algi" to (mikVar && simdi - algiSon < 260), "ham" to (if (mikVar) k.algi.duzey else 0f), "esik" to k.algi.esik,
          "caliyor" to (caliyor || yukleniyor), "konum" to konum, "sure" to sure, "kulaklik" to kulaklik, "kayit" to (if (kayitBas > 0) simdi - kayitBas else 0L), "uyg" to uygYazi, "odak" to (odakKat == 1f), "telSessiz" to (akisKat == 0f)))
        k.kanallar.values.forEach { it.tepe = 0f }; cikTepe = 0f
        ana.post { calar?.let { konum = it.currentPosition; sure = if (it.duration == C.TIME_UNSET) 0 else it.duration }; sesYaz() }
      }
      // Saat: ses kartı bekletir; kart yoksa ya da bozulduysa süreyle bekle
      val w = try { iz?.write(yer, 0, yer.size, AudioTrack.WRITE_BLOCKING) ?: -1 } catch (_: Exception) { -1 }
      if (w < 0) { try { iz?.release() } catch (_: Exception) {}; iz = if (say % 40 == 0L) try { izAc() } catch (_: Exception) { null } else null; izVar = iz != null }
      beklenen += sure1; val fark = beklenen - System.nanoTime(); if (fark > 120_000_000L) Thread.sleep((fark - 120_000_000L) / 1_000_000L + 1) else if (fark < -600_000_000L) beklenen = System.nanoTime()
    } catch (e: Throwable) { if (++ariza % 40 == 1) bildir("hata", mapOf("nerede" to "mikser", "mesaj" to (e.message ?: e.javaClass.simpleName))); Thread.sleep(20) }
    try { iz?.release() } catch (_: Exception) {}; izVar = false
  }
  private fun kulaklikVar() = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any { it.type in intArrayOf(AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_USB_HEADSET, 26 /* BLE_HEADSET */) }
  /** Telefonun medya sesi düğmesinin hoparlöre etkisi (0-1). */
  private fun akisDuzeyi(): Float = try { val s = am.getStreamVolume(AudioManager.STREAM_MUSIC); if (s == 0) 0f else if (Build.VERSION.SDK_INT >= 28) 10f.pow(am.getStreamVolumeDb(AudioManager.STREAM_MUSIC, s, AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) / 20f).coerceIn(0f, 1f) else (s.toFloat() / am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)).pow(2) } catch (_: Exception) { 1f }
}
