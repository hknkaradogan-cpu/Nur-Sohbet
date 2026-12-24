import { requireOptionalNativeModule } from 'expo';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import type { Out, OutStatus } from './out.types';
// Telefon çıkışı: arka planda ve kilit ekranında çalmaya devam eder.
let player: AudioPlayer | null = null, clock: AudioPlayer | null = null;
let cb: (s: OutStatus) => void = () => {}, tick: () => void = () => {};
let pendingSeek: number | null = null;
// Canlı hat (modules/nur-mikser, Hat.kt): sesi yerli çalar verir. Bu sırada ana oynatıcı sessiz bir döngü çalar; kilit ekranı kartı, arka planda çalma ve ses önceliği onunla sürer.
type Hat = { dinleAc(url: string): void; dinleKapat(): void; dinleSes(v: number): void; addListener(ad: 'hatDinle', f: (e: { durum: string; ms?: number }) => void): unknown };
const H = requireOptionalNativeModule<Hat>('NurMikser'); const SESSIZ = require('../../assets/sessiz.mp3');
let hatUrl: string | null = null, hatAcik = false, hatCaldi = false, hatYedek = '', hatKusur = 0, yedek = false;
const hatKes = () => { if (hatAcik) { hatAcik = false; H?.dinleKapat(); } }; const hatBirak = () => { hatKes(); if (hatUrl) { hatUrl = null; if (player) player.loop = false; } };
const hatBagla = (u: string) => { hatAcik = true; hatCaldi = false; H!.dinleAc(u); };
H?.addListener('hatDinle', (e) => {
  if (!hatAcik) return; const s = { playing: false, buffering: false, idle: false, ended: false, error: null };
  if (e.durum === 'caliyor') cb({ ...s, playing: true }); else if (e.durum === 'bekliyor') cb({ ...s, buffering: true });
  else if (e.durum === 'yok') { hatKusur = Date.now(); const y = hatYedek; hatBirak(); out.load(y, true, 0); yedek = true; } // hatta ses yok: eski yoldan sürer
});
let want = false; // saat oynatıcısı çalmalı mı? Kulaklık tuşu yanlışlıkla onu duraklatırsa radyoya yansıtılır
function ensure() {
  if (player) return player;
  player = createAudioPlayer(null, { updateInterval: 1000 });
  player.addListener('playbackStatusUpdate', (s) => {
    if (hatUrl) { // sessiz döngü: yalnızca kilit ekranından ya da başka uygulamanın sesiyle duraklatılıp sürdürüldüğü anlaşılır
      if (s.playing) { if (!hatAcik) { hatBagla(hatUrl); cb({ playing: true, buffering: false, idle: false, ended: false, error: null }); } hatCaldi = true; }
      else if (hatAcik && hatCaldi && s.playbackState === 'ready' && !s.isBuffering) { hatKes(); cb({ playing: false, buffering: false, idle: true, ended: false, error: null }); }
      return;
    }
    if (pendingSeek !== null && s.isLoaded) { const t = pendingSeek; pendingSeek = null; void player!.seekTo(t).then(() => player!.play()).catch(() => player!.play()); return; }
    cb({ playing: s.playing && !s.isBuffering, buffering: s.isBuffering || pendingSeek !== null, idle: s.playbackState === 'ready' && !s.playing, ended: s.didJustFinish, error: s.error });
  });
  // Sessiz saat: Android arka planda JS zamanlayıcılarını durdurur, bu oynatıcı düzenli "tik" üretir.
  clock = createAudioPlayer(require('../../assets/sessiz.mp3'), { updateInterval: 5000 });
  clock.loop = true;
  clock.addListener('playbackStatusUpdate', (s) => { if (s.playing) tick(); else if (want && s.playbackState === 'ready' && !s.isBuffering) { want = false; player?.pause(); } });
  return player;
}
export const out: Out = {
  listen(a, b) { cb = a; tick = b; },
  async begin(meta) {
    await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix', allowsRecording: false, shouldRouteThroughEarpiece: false });
    const p = ensure();
    p.setActiveForLockScreen(true, meta, { isLiveStream: true, showSeekForward: false, showSeekBackward: false });
    want = true; clock!.play();
  },
  meta(m) { player?.updateLockScreenMetadata(m); },
  canli(hat, hls) {
    if (!hat || !H || Date.now() - hatKusur < 20000) { out.load(hls, true, 0); yedek = true; return; }
    const p = ensure(); hatBirak(); yedek = false; hatYedek = hls; pendingSeek = null; hatUrl = hat; p.replace(SESSIZ); p.loop = true; p.play(); hatBagla(hat);
  },
  yedekte: () => yedek,
  load(url, _hls, startSec) { hatBirak(); yedek = false; const p = ensure(); pendingSeek = startSec > 2 ? startSec : null; p.replace({ uri: url }); if (pendingSeek === null) p.play(); },
  resume() { want = true; player?.play(); clock?.play(); },
  pause() { hatBirak(); yedek = false; pendingSeek = null; player?.pause(); },
  end() { hatBirak(); yedek = false; pendingSeek = null; player?.pause(); player?.clearLockScreenControls(); player?.replace(null); want = false; clock?.pause(); }, // boşaltılmazsa oynatıcı durdurulmuşken de canlı listeyi sorup durur
  volume(v) { ensure().volume = v; H?.dinleSes(v); },
};
