package expo.modules.nurmikser

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.media.MediaCodec
import android.media.MediaFormat
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import android.util.Log
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString
import okio.ByteString.Companion.toByteString
import org.json.JSONObject

// Canlı hat: ses, saniyelik dosyalar yerine saniyenin onda biri kadar parçalarla doğrudan dağıtıcıdan geçer (sunucu/canli).
// Adresi sunucu verir. Hat kapalıysa ya da kurulamazsa ses eski yoldan (HLS) gitmeye devam eder.
// İleti: 'N', sürüm, oturum (2 bayt), ileti no (4), kare no (4), ardından ADTS kareleri.
private const val BASLIK = 12
private val istemci by lazy { OkHttpClient.Builder().pingInterval(6, TimeUnit.SECONDS).connectTimeout(6, TimeUnit.SECONDS).readTimeout(0, TimeUnit.SECONDS).build() }
private fun tur(t: String) = try { JSONObject(t).optString("t") } catch (_: Exception) { "" }

/** Yayıncı ucu. Kopunca uygulamaya haber verir; uygulama yeni jetonla yeniden açar. */
object HatYayin {
  private const val KARE = 5 // bir iletide beş AAC karesi: yaklaşık 0,12 saniye
  private val kusak = AtomicInteger()
  @Volatile private var soket: WebSocket? = null
  @Volatile private var hazir = false
  private val b = ByteArrayOutputStream(8192); private var say = 0; private var no = 0; private var kareNo = 0; private var oturum = 0; private var sonKusak = -1
  fun ac(url: String, jeton: String) {
    kapat(); val k = kusak.get()
    soket = istemci.newWebSocket(Request.Builder().url(url).build(), object : WebSocketListener() {
      override fun onOpen(webSocket: WebSocket, response: Response) { webSocket.send(JSONObject().put("jwt", jeton).toString()) }
      override fun onMessage(webSocket: WebSocket, text: String) { if (kusak.get() == k && tur(text) == "tamam") { hazir = true; Motor.bildir("hat", mapOf("durum" to "bagli")) } }
      override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null); son(k, code) }
      override fun onClosed(webSocket: WebSocket, code: Int, reason: String) = son(k, code)
      override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = son(k, 0)
    })
  }
  private fun son(k: Int, kod: Int) { if (!kusak.compareAndSet(k, k + 1)) return; hazir = false; soket = null; Motor.bildir("hat", mapOf("durum" to when (kod) { 4003 -> "red"; 4009 -> "baska"; else -> "koptu" })) }
  fun kapat() { kusak.incrementAndGet(); hazir = false; try { soket?.close(1000, null) } catch (_: Exception) {}; soket = null }
  /** Kodlayıcı her kareyi buraya da verir. Ağ tıkanırsa ses birikmez, atlanır: canlı yayın geride kalmaz. */
  fun ver(kare: ByteArray) {
    if (!hazir) { if (say > 0) { b.reset(); say = 0 }; return }
    val k = kusak.get(); if (k != sonKusak) { sonKusak = k; oturum = (SystemClock.elapsedRealtime() and 0xFFFF).toInt(); no = 0; b.reset(); say = 0 }
    if (say == 0) { b.write(ByteBuffer.allocate(BASLIK).put('N'.code.toByte()).put(1).putShort(oturum.toShort()).putInt(no).putInt(kareNo).array()) }
    b.write(kare); kareNo++; if (++say < KARE) return
    val s = soket; if (s != null && s.queueSize() < 24000) s.send(b.toByteArray().toByteString()); no++; b.reset(); say = 0
  }
}

/** Dinleyici ucu: gelen kareleri çözer, küçük bir tamponla çalar. Tampon ağın durumuna göre kendini ayarlar. */
class HatCalar(private val url: String) {
  private val kilit = Object(); private val sira = ArrayDeque<ByteArray>(); private val ana = Handler(Looper.getMainLooper())
  @Volatile private var acik = true
  @Volatile private var soket: WebSocket? = null
  @Volatile private var sonSes = SystemClock.elapsedRealtime()
  @Volatile var ses = 1f
  private var oturum = -1; private var sonNo = -1; private var deneme = 0; private var sonHaber = ""
  private val isp = Thread({ cal() }, "nur-dinle")
  fun basla() { baglan(); isp.start(); ana.postDelayed(::buradayim, 10000) }
  fun kapat() { acik = false; ana.removeCallbacksAndMessages(null); try { soket?.close(1000, null) } catch (_: Exception) {}; synchronized(kilit) { kilit.notifyAll() } }
  private fun haber(d: String, ek: Map<String, Any?> = emptyMap()) { if (!acik || (d == sonHaber && ek.isEmpty())) return; sonHaber = d; Motor.bildir("hatDinle", mapOf<String, Any?>("durum" to d) + ek) }
  private fun buradayim() { if (!acik) return; soket?.send("n"); ana.postDelayed(::buradayim, 10000) }
  private fun baglan() {
    if (!acik) return; val bu = AtomicInteger(1)
    fun bitti() { if (bu.getAndSet(0) == 1 && acik) ana.postDelayed(::baglan, min(4000L, 200L shl min(deneme++, 5))) }
    soket = istemci.newWebSocket(Request.Builder().url(url).build(), object : WebSocketListener() {
      override fun onMessage(webSocket: WebSocket, text: String) { if (tur(text) == "selam") { deneme = 0; if (text.contains("\"canli\":false")) sonSes = min(sonSes, SystemClock.elapsedRealtime() - 1500) } }
      override fun onMessage(webSocket: WebSocket, bytes: ByteString) { if (bu.get() == 1) al(bytes.toByteArray()) }
      override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null); bitti() }
      override fun onClosed(webSocket: WebSocket, code: Int, reason: String) = bitti()
      override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = bitti()
    })
  }
  private fun al(x: ByteArray) {
    if (x.size < BASLIK + 7 || x[0] != 'N'.code.toByte()) return; val g = ByteBuffer.wrap(x); val o = g.getShort(2).toInt() and 0xFFFF; val n = g.getInt(4)
    if (o != oturum) { oturum = o; sonNo = -1 }; if (n <= sonNo) return; sonNo = n; sonSes = SystemClock.elapsedRealtime()
    synchronized(kilit) {
      var i = BASLIK
      while (i + 7 <= x.size && x[i] == 0xFF.toByte()) { val u = ((x[i + 3].toInt() and 3) shl 11) or ((x[i + 4].toInt() and 0xFF) shl 3) or ((x[i + 5].toInt() and 0xFF) shr 5); if (u < 8 || i + u > x.size) break; sira.addLast(x.copyOfRange(i, i + u)); i += u }
      kilit.notifyAll()
    }
  }

  private var cozucu: MediaCodec? = null; private var iz: AudioTrack? = null; private var hiz = 0; private var kanal = 0; private var yazilan = 0L
  private var sessizAn = 0L; private val gunluk = Log.isLoggable("nur-hat", Log.DEBUG)
  private fun kur(k: ByteArray) {
    val si = (k[2].toInt() shr 2) and 15; val sr = intArrayOf(96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000).getOrElse(si) { 44100 }; val kn = (((k[2].toInt() and 1) shl 2) or ((k[3].toInt() and 0xFF) shr 6)).coerceIn(1, 2)
    if (cozucu != null && sr == hiz && kn == kanal) return; birak(); hiz = sr; kanal = kn
    val f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, sr, kn); f.setByteBuffer("csd-0", ByteBuffer.wrap(byteArrayOf(((2 shl 3) or (si shr 1)).toByte(), (((si and 1) shl 7) or (kn shl 3)).toByte()))); f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 8192)
    cozucu = MediaCodec.createDecoderByType(MediaFormat.MIMETYPE_AUDIO_AAC).apply { configure(f, null, null, 0); start() }
    val m = if (kn == 2) AudioFormat.CHANNEL_OUT_STEREO else AudioFormat.CHANNEL_OUT_MONO; val enAz = AudioTrack.getMinBufferSize(sr, m, AudioFormat.ENCODING_PCM_16BIT)
    iz = AudioTrack.Builder().setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
      .setAudioFormat(AudioFormat.Builder().setSampleRate(sr).setChannelMask(m).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build()).setBufferSizeInBytes(max(enAz, sr / 8 * 2 * kn)).setTransferMode(AudioTrack.MODE_STREAM).build().apply { setVolume(ses); play() }
    yazilan = 0
  }
  private fun birak() { try { cozucu?.stop() } catch (_: Exception) {}; try { cozucu?.release() } catch (_: Exception) {}; cozucu = null; try { iz?.pause(); iz?.flush(); iz?.release() } catch (_: Exception) {}; iz = null }
  /** Ses kartında bekleyen ses, milisaniye. */
  private fun kartta(): Int { val t = iz ?: return 0; if (hiz == 0) return 0; return ((yazilan - (t.playbackHeadPosition.toLong() and 0xFFFFFFFFL)).coerceAtLeast(0) * 1000 / hiz).toInt() }
  private fun kareMs() = if (hiz > 0) 1024000f / hiz else 23.2f

  private fun cal() {
    Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO)
    var hedef = 300f; var caliyor = false; var iyi = SystemClock.elapsedRealtime(); var oran = 1f; var sesli = -1f; val bilgi = MediaCodec.BufferInfo(); var pcm = ShortArray(4096); var ust = 0L; var bildirAn = 0L
    try {
      while (acik) {
        val simdi = SystemClock.elapsedRealtime()
        if (!caliyor) {
          val hazir = synchronized(kilit) { if (sira.size * kareMs() < hedef) kilit.wait(100); sira.size * kareMs() >= hedef }
          if (!hazir) { if (simdi - sonSes > 5000) { haber("yok"); sonSes = simdi }; continue }
          // Bekleme sırasında fazla birikmişse en yeni kısımdan başlanır
          synchronized(kilit) { while (sira.size * kareMs() > hedef + 150) sira.removeFirst() }; caliyor = true; iyi = simdi; ust = 0
        }
        val k = synchronized(kilit) { if (sira.isEmpty()) kilit.wait(15); sira.removeFirstOrNull() }
        if (k == null) { if (kartta() < 12) { caliyor = false; hedef = min(1500f, hedef + 120); haber("bekliyor") }; continue }
        kur(k); val c = cozucu!!; val t = iz!!; if (sesli != ses) { sesli = ses; t.setVolume(ses) }
        val i = c.dequeueInputBuffer(30000); if (i >= 0) { val g = c.getInputBuffer(i)!!; g.clear(); g.put(k, 7, k.size - 7); c.queueInputBuffer(i, 0, k.size - 7, 0, 0) }
        while (true) {
          val o = c.dequeueOutputBuffer(bilgi, 0); if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) continue; if (o < 0) break
          if (bilgi.size > 0) { val g = c.getOutputBuffer(o)!!; g.position(bilgi.offset); g.limit(bilgi.offset + bilgi.size); val n = bilgi.size / 2; if (pcm.size < n) pcm = ShortArray(n); g.order(ByteOrder.nativeOrder()).asShortBuffer().get(pcm, 0, n); if (gunluk) izle(pcm, n); t.write(pcm, 0, n); yazilan += n / kanal }
          c.releaseOutputBuffer(o, false)
        }
        haber("caliyor")
        // Gecikme denetimi: fazla biriken ses önce yüzde bir hızla eritilir, çok birikirse atlanır. Uzun süre sorunsuzsa tampon küçülür.
        val biriken = synchronized(kilit) { sira.size } * kareMs() + kartta(); val fazla = biriken - hedef - 60
        if (fazla > 1200) synchronized(kilit) { while (sira.size * kareMs() > hedef) sira.removeFirst() }
        ust = if (fazla > 160 || (ust > 0 && fazla > 20)) (if (ust == 0L) simdi else ust) else 0
        val y = if (ust > 0 && simdi - ust > 1000) 1.01f else 1f; if (y != oran) { oran = y; t.playbackRate = (hiz * oran).toInt() }
        if (simdi - iyi > 45000) { iyi = simdi; hedef = max(250f, hedef - 60) }
        if (simdi - bildirAn > 5000) { bildirAn = simdi; Motor.bildir("hatDinle", mapOf("durum" to "tampon", "ms" to biriken.toInt(), "hedef" to hedef.toInt())) }
      }
    } catch (e: Throwable) { if (acik) haber("yok", mapOf("mesaj" to (e.message ?: e.javaClass.simpleName))) }
    finally { birak() }
  }
  /** Sınama: sessizlikten sese geçiş anını günlüğe yazar, uçtan uca gecikme bununla ölçülür. */
  private fun izle(p: ShortArray, n: Int) { var u = 0; for (i in 0 until n) u = max(u, abs(p[i].toInt())); val s = SystemClock.elapsedRealtime(); if (u < 300) { if (sessizAn == 0L) sessizAn = s } else if (u > 2000) { if (sessizAn > 0 && s - sessizAn > 400) Log.d("nur-hat", "SES ${System.currentTimeMillis() + kartta()}"); sessizAn = 0 } }
}
object HatDinle {
  private var x: HatCalar? = null; private var ses = 1f
  @Synchronized fun ac(url: String) { x?.kapat(); x = HatCalar(url).also { it.ses = ses; it.basla() } }
  @Synchronized fun kapat() { x?.kapat(); x = null }
  @Synchronized fun sesi(v: Float) { ses = v; x?.ses = v }
}
