import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useSyncExternalStore } from 'react';
import { kilit, radio, tekSes } from '../shared/radio';
import { ayniAyet } from './takipVeri';
// Kur'an Dinle: tam sure tilaveti, arka planda ve kilit ekranında sürer. Kaynak: mp3quran.net
export const OKUYAN: [string, string][] = [['mishary-alafasy/r1', 'Mişari Raşid el-Afâsî'], ['abdulbasit-abdulsamad/r3', 'Abdülbâsıt Abdüssamed'], ['mahmoud-husary/r1', 'Mahmûd Halîl el-Husarî'], ['muhammad-minshawi/r1', 'Muhammed Sıddîk el-Minşâvî'], ['abdulrahman-sudais/r1', 'Abdurrahman es-Sudeys'], ['maher-muaiqly/r1', 'Mâhir el-Muaykılî'], ['saad-ghamdi/r1', 'Saad el-Gâmidî']];
export const RADYO: [string, string][] = [['https://backup.qurango.net/radio/mix', 'Kesintisiz tilavet'], ['https://backup.qurango.net/radio/translation_quran_turkish', 'Türkçe mealli tilavet']];
type S = { sure: number | null; canli: string | null; okuyan: string; on: boolean; yukleniyor: boolean; pos: number; dur: number; hata: boolean; uyku: number | null };
let s: S = { sure: null, canli: null, okuyan: OKUYAN[0][0], on: false, yukleniyor: false, pos: 0, dur: 0, hata: false, uyku: null };
const subs = new Set<() => void>(); const set = (p: Partial<S>) => { s = { ...s, ...p }; subs.forEach((f) => f()); };
let p: AudioPlayer | null = null, bekle: number | null = null, adlar: string[] = [];
void AsyncStorage.getItem('kuran-calar').then((x) => { if (x) { const { sure, okuyan, pos } = JSON.parse(x); set({ sure, okuyan, pos }); } }).catch(() => {});
const sakla = () => void AsyncStorage.setItem('kuran-calar', JSON.stringify({ sure: s.sure, okuyan: s.okuyan, pos: Math.floor(s.pos) })).catch(() => {});
let sonKayit = 0;
/** Son bilinen konum; saniyelik haberler arasındaki yer saatten bulunur (takip işareti için). */
let taban = { ms: 0, at: 0, cal: false };
function hazir() {
  if (p) return p; p = createAudioPlayer(null, { updateInterval: 1000 });
  p.addListener('playbackStatusUpdate', (x) => {
    if (x.error) { set({ hata: true, on: false, yukleniyor: false }); return; }
    if (bekle !== null) { if (x.isLoaded) { const t = bekle; bekle = null; taban = { ms: t * 1000, at: Date.now(), cal: false }; void p!.seekTo(t).finally(() => p!.play()); } return; }
    taban = { ms: x.currentTime * 1000, at: Date.now(), cal: x.playing && !x.isBuffering };
    if (x.didJustFinish) { if (s.sure) { if (s.sure < 114) void kuran.cal(s.sure + 1); else { set({ on: false, pos: 0 }); } } return; }
    if (s.uyku && Date.now() > s.uyku) { set({ uyku: null }); kuran.dur(); return; }
    if (x.playing && kilit.yayinda) { kuran.dur(); return; }
    set({ on: x.playing || (x.isBuffering && s.on), yukleniyor: x.isBuffering, pos: s.canli ? 0 : x.currentTime || s.pos, dur: s.canli ? 0 : x.duration || 0 });
    if (x.playing && Date.now() - sonKayit > 10000) { sonKayit = Date.now(); sakla(); }
  });
  return p;
}
async function ac(url: string, title: string, artist: string, from = 0) {
  if (kilit.yayinda) return; if (radio.on()) radio.stop();
  set({ on: true, yukleniyor: true, hata: false });
  await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix', allowsRecording: false });
  const x = hazir(); bekle = from > 0.3 ? from : null; taban = { ms: from * 1000, at: Date.now(), cal: false }; x.replace({ uri: url }); x.setActiveForLockScreen(true, { title, artist }, { showSeekBackward: true, showSeekForward: true, isLiveStream: !!s.canli }); if (bekle === null) x.play();
}
export const kuran = {
  adlariVer(a: string[]) { adlar = a; },
  async cal(sure: number, from = 0) { set({ sure, canli: null, pos: from, dur: 0 }); sakla(); await ac(`https://cdn.mp3quran.net/audio/${s.okuyan}/${String(sure).padStart(3, '0')}.mp3`, `${adlar[sure - 1] ?? sure} Suresi`, OKUYAN.find((o) => o[0] === s.okuyan)![1], from); },
  async radyo(url: string, ad: string) { set({ canli: url, pos: 0, dur: 0 }); await ac(url, ad, "Kur'an Dinle"); },
  /** Sureyi verilen saniyeden çalar; aynı sure zaten yüklüyse yalnızca oraya gider. */
  async ayet(sure: number, sn: number) { if (p && !s.canli && s.sure === sure && s.dur > 0 && bekle === null) { taban = { ms: sn * 1000, at: Date.now(), cal: false }; set({ pos: sn, on: true }); if (radio.on()) radio.stop(); await p.seekTo(sn).catch(() => {}); p.play(); } else await kuran.cal(sure, sn); },
  konum: () => (bekle !== null ? bekle * 1000 : taban.cal ? taban.ms + Math.min(1500, Date.now() - taban.at) : taban.ms),
  durum: () => s,
  dur() { p?.pause(); taban = { ...taban, ms: kuran.konum(), cal: false }; set({ on: false, yukleniyor: false }); if (!s.canli) sakla(); },
  gecis() { if (s.on) kuran.dur(); else if (s.canli) void kuran.radyo(s.canli, RADYO.find((r) => r[0] === s.canli)?.[1] ?? ''); else void kuran.cal(s.sure ?? 1, s.pos); },
  adim(d: number) { const n = (s.sure ?? 1) + d; if (n >= 1 && n <= 114) void kuran.cal(n); },
  sar(d: number) { if (!p || s.canli) return; const t = Math.max(0, Math.min(s.dur - 1, s.pos + d)); set({ pos: t }); void p.seekTo(t); },
  git(oran: number) { if (p && s.dur) { set({ pos: oran * s.dur }); void p.seekTo(oran * s.dur); } },
  okuyan(o: string) { if (o === s.okuyan) return; const cal = s.on && !s.canli; const from = s.sure && !s.canli ? ayniAyet(s.okuyan, o, s.sure, s.on ? kuran.konum() : s.pos * 1000) : 0; set({ okuyan: o, pos: from, dur: 0 }); sakla(); if (cal && s.sure) void kuran.cal(s.sure, from); },
  uyku(dk: number | null) { set({ uyku: dk ? Date.now() + dk * 60000 : null }); },
};
tekSes.kuranDur = () => { if (s.on) kuran.dur(); p?.clearLockScreenControls(); };
export const useKuran = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => s, () => s);
