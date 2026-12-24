// Yalnızca sınama derlemesinde çalışır: emülatörün sessiz mikrofonundan okunan örneklerin yerine kayıtlı bir konuşma koyar: 7 saniye konuşma, 7 saniye sessizlik. Ölçülen tonların bandı (500 ve 900 Hz) konuşmadan çıkarılmıştır.
// Kayıt cihazının açılması, kapanması ve hızı gerçek kalır; mikrofon kapalıyken yine hiç veri akmaz. Yayın derlemesine girmez.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const M = 'modules/nur-mikser/android/src/main/', K = M + 'java/expo/modules/nurmikser/Motor.kt';
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', 'tests/ses/konusma.wav', '-af', 'atrim=0:7,bandreject=f=500:width_type=h:w=180,bandreject=f=500:width_type=h:w=180,bandreject=f=900:width_type=h:w=180,bandreject=f=900:width_type=h:w=180,apad=pad_dur=7', '-ar', '44100', '-ac', '1', '-c:a', 'pcm_s16le', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', M + 'res/raw/sahte_mik.wav']);
let s = readFileSync(K, 'utf8'); const a = 'AudioRecord.READ_NON_BLOCKING); if (n <= 0) break; tek.yaz(ham, n)', b = '  private fun izAc(): AudioTrack {';
if (!s.includes(a) || !s.includes(b)) throw new Error('Motor.kt değişmiş, sınama yaması uymuyor');
s = s.replace(a, 'AudioRecord.READ_NON_BLOCKING); if (n <= 0) break; sahte(ham, n); tek.yaz(ham, n)').replace(b, '  private var sahteI = 0\n  private fun sahte(h: ShortArray, n: Int) { val v = yukle(R.raw.sahte_mik); for (k in 0 until n) { h[k] = (v[sahteI] * 32767).toInt().toShort(); sahteI = (sahteI + 1) % v.size } }\n' + b);
writeFileSync(K, s); console.log('sahte mikrofon takıldı');
