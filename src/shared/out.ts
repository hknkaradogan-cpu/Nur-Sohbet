import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import type { Out, OutStatus } from './out.types';
// Telefon çıkışı: arka planda ve kilit ekranında çalmaya devam eder.
let player: AudioPlayer | null = null, clock: AudioPlayer | null = null;
let cb: (s: OutStatus) => void = () => {}, tick: () => void = () => {};
let pendingSeek: number | null = null;
let want = false; // saat oynatıcısı çalmalı mı? Kulaklık tuşu yanlışlıkla onu duraklatırsa radyoya yansıtılır
function ensure() {
  if (player) return player;
  player = createAudioPlayer(null, { updateInterval: 1000 });
  player.addListener('playbackStatusUpdate', (s) => {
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
  load(url, _hls, startSec) { const p = ensure(); pendingSeek = startSec > 2 ? startSec : null; p.replace({ uri: url }); if (pendingSeek === null) p.play(); },
  resume() { want = true; player?.play(); clock?.play(); },
  pause() { pendingSeek = null; player?.pause(); },
  end() { pendingSeek = null; player?.pause(); player?.clearLockScreenControls(); player?.replace(null); want = false; clock?.pause(); }, // boşaltılmazsa oynatıcı durdurulmuşken de canlı listeyi sorup durur
  volume(v) { ensure().volume = v; },
};
