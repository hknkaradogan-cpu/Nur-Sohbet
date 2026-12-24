package expo.modules.nurmikser

import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.TimeUnit

/** PCM alır, AAC üretir. Mikser hiç beklemesin diye kendi iş parçacığında çalışır. */
abstract class Kodlayici(private val bit: Int, ad: String) {
  private val kuyruk = ArrayBlockingQueue<ShortArray>(128)
  @Volatile private var acik = true
  @Volatile var hata: String? = null
  private val isp = Thread({ calis() }, ad)
  fun basla() = isp.start()
  fun ver(b: ShortArray) { if (acik && !kuyruk.offer(b)) { kuyruk.poll(); kuyruk.offer(b) } }
  fun kapat() { acik = false; if (Thread.currentThread() !== isp) isp.join(3000) }
  protected abstract fun kare(b: ByteBuffer, bilgi: MediaCodec.BufferInfo)
  protected open fun bicim(f: MediaFormat) {}
  protected open fun bitti() {}

  private fun calis() {
    var c: MediaCodec? = null
    try {
      val f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, SR, 2)
      f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC); f.setInteger(MediaFormat.KEY_BIT_RATE, bit); f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, BLOK * 4 * 2)
      c = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC); c.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE); c.start()
      var ornek = 0L; var son = false; var elde: ShortArray? = null; val bilgi = MediaCodec.BufferInfo()
      while (true) {
        if (!son) {
          val b = elde ?: kuyruk.poll(if (acik) 60 else 0, TimeUnit.MILLISECONDS)
          elde = b // kodlayıcıda yer yoksa ses kaybolmasın, sonraki turda yeniden denenir
          if (b != null || !acik) {
            val i = c.dequeueInputBuffer(20000)
            if (i >= 0) {
              val g = c.getInputBuffer(i)!!; g.clear(); val us = ornek * 1000000L / SR
              if (b != null) { g.order(ByteOrder.nativeOrder()).asShortBuffer().put(b); c.queueInputBuffer(i, 0, b.size * 2, us, 0); ornek += b.size / 2; elde = null }
              else { c.queueInputBuffer(i, 0, 0, us, MediaCodec.BUFFER_FLAG_END_OF_STREAM); son = true }
            }
          }
        }
        while (true) {
          val o = c.dequeueOutputBuffer(bilgi, if (son) 20000 else 0)
          if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { bicim(c.outputFormat); continue }
          if (o < 0) break
          val g = c.getOutputBuffer(o)!!
          if (bilgi.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0 && bilgi.size > 0) { g.position(bilgi.offset); g.limit(bilgi.offset + bilgi.size); kare(g, bilgi) }
          val bitis = bilgi.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
          c.releaseOutputBuffer(o, false); if (bitis) { bitti(); return }
        }
      }
    } catch (e: Exception) { hata = e.message ?: e.javaClass.simpleName; Motor.bildir("hata", mapOf("nerede" to "kodlayici", "mesaj" to hata)) }
    finally { acik = false; try { c?.stop() } catch (_: Exception) {}; try { c?.release() } catch (_: Exception) {} }
  }
}

/** Yayın: ADTS karelerini parçalara böler (süresini sunucu belirler), her parçayı dosyaya yazar; göndermek uygulamanın işidir. Canlı hat açıksa aynı kareler oraya da anında gider. */
class YayinKodlayici(bit: Int, private val klasor: File, dilimMs: Int) : Kodlayici(bit, "nur-yayin") {
  private val b = ByteArrayOutputStream(80000); private var kare = 0; private var no = 0; private var toplam = 0L
  private val boy = Math.round(dilimMs.coerceIn(500, 6000) * SR / (1000.0 * BLOK)).toInt()
  override fun kare(b: ByteBuffer, bilgi: MediaCodec.BufferInfo) {
    val n = bilgi.size; val u = n + 7; val h = ByteArray(u)
    h[0] = 0xFF.toByte(); h[1] = 0xF1.toByte(); h[2] = ((1 shl 6) or (4 shl 2) or (2 shr 2)).toByte(); h[3] = (((2 and 3) shl 6) or (u shr 11)).toByte()
    h[4] = ((u shr 3) and 0xFF).toByte(); h[5] = (((u and 7) shl 5) or 0x1F).toByte(); h[6] = 0xFC.toByte()
    b.get(h, 7, n); HatYayin.ver(h); this.b.write(h); if (++kare >= boy) kes()
  }
  override fun bitti() { if (kare > 12) kes() }
  private fun kes() {
    val ms = kare * BLOK * 1000L / SR
    try {
      val f = File(klasor, "dilim-${no}.aac"); f.outputStream().use { it.write(damga(toplam * 1000.0 / SR)); b.writeTo(it) }
      Motor.bildir("dilim", mapOf("yol" to f.absolutePath, "ms" to ms.toInt(), "no" to no))
    } catch (e: Exception) { Motor.bildir("hata", mapOf("nerede" to "dilim", "mesaj" to e.message)) }
    no++; toplam += kare * BLOK.toLong(); kare = 0; b.reset()
  }
  /** HLS'in istediği zaman damgası (ID3 PRIV, 90 kHz). */
  private fun damga(ms: Double): ByteArray {
    val o = ByteArray(73); byteArrayOf(0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 63, 0x50, 0x52, 0x49, 0x56, 0, 0, 0, 53, 0, 0).copyInto(o)
    "com.apple.streaming.transportStreamTimestamp".toByteArray().copyInto(o, 20); var t = Math.round(ms * 90) % 8589934592L
    for (i in 72 downTo 65) { o[i] = (t and 255).toByte(); t = t shr 8 }; return o
  }
}

/** Yayının telefona kaydı (m4a). */
class KayitKodlayici(bit: Int, val dosya: File) : Kodlayici(bit, "nur-kayit") {
  private val m = MediaMuxer(dosya.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4); private var iz = -1
  override fun bicim(f: MediaFormat) { iz = m.addTrack(f); m.start() }
  override fun kare(b: ByteBuffer, bilgi: MediaCodec.BufferInfo) { if (iz >= 0) m.writeSampleData(iz, b, bilgi) }
  override fun bitti() { try { if (iz >= 0) m.stop() } finally { m.release() } }
}
