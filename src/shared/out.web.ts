import Hls from 'hls.js';
import { HatCalar, hatDinlenir } from './hat.web';
import type { Out, OutStatus } from './out.types';
let calar: HatCalar | null = null, ctx: AudioContext | null = null, seviye = 1, hatKusur = 0, yedek = false;
const hatBirak = () => { calar?.kapat(); calar = null; };
let a: HTMLAudioElement | null = null, hls: Hls | null = null, timer: ReturnType<typeof setInterval> | undefined;
let cb: (s: OutStatus) => void = () => {}, tick: () => void = () => {};
const send = (x: Partial<OutStatus> = {}) => a && !calar && cb({ playing: !a.paused && a.readyState > 2, buffering: !a.paused && a.readyState <= 2, idle: a.paused && !a.ended && a.readyState > 2, ended: false, error: null, ...x });
function ensure() {
  if (a) return a;
  a = new Audio(); a.preload = 'auto';
  for (const e of ['playing', 'waiting', 'pause']) a.addEventListener(e, () => send());
  a.addEventListener('ended', () => send({ ended: true, playing: false }));
  a.addEventListener('error', () => { if (a!.getAttribute('src')) send({ error: 'medya', playing: false }); });
  return a;
}
export const out: Out = {
  listen(x, y) { cb = x; tick = y; },
  async begin(m) { ensure(); if (hatDinlenir()) { ctx ??= new AudioContext({ sampleRate: 44100, latencyHint: 'interactive' }); if (ctx.state !== 'running') void ctx.resume().catch(() => {}); } clearInterval(timer); timer = setInterval(() => tick(), 5000); out.meta(m); },
  meta(m) { if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: m.title, artist: m.artist }); },
  canli(hat, hlsUrl) {
    if (!hat || !ctx || !hatDinlenir() || Date.now() - hatKusur < 20000) { out.load(hlsUrl, true, 0); yedek = true; return; }
    hatBirak(); hls?.destroy(); hls = null; a?.pause(); yedek = false; const s = { playing: false, buffering: false, idle: false, ended: false, error: null };
    const c = new HatCalar(hat, ctx, seviye, (d) => { if (calar !== c) return; if (d === 'yok') { hatKusur = Date.now(); hatBirak(); out.load(hlsUrl, true, 0); yedek = true; } else cb({ ...s, playing: d === 'caliyor', buffering: d === 'bekliyor' }); }); calar = c;
  },
  yedekte: () => yedek,
  load(url, isHls, startSec) {
    hatBirak(); yedek = false; const p = ensure(); hls?.destroy(); hls = null;
    if (isHls && Hls.isSupported()) {
      hls = new Hls({ liveSyncDurationCount: 2, liveMaxLatencyDurationCount: 8, maxLiveSyncPlaybackRate: 1.05 });
      hls.on(Hls.Events.ERROR, (_e, d) => { if (d.fatal) send({ error: d.details, playing: false }); });
      hls.loadSource(url); hls.attachMedia(p);
    } else { p.src = url; if (startSec > 2) p.addEventListener('loadedmetadata', () => { p.currentTime = startSec; }, { once: true }); }
    void p.play().catch(() => send({ error: null, idle: true }));
  },
  resume() { void a?.play().catch(() => {}); },
  pause() { hatBirak(); yedek = false; hls?.destroy(); hls = null; a?.pause(); }, // yok edilmezse canlı listeyi sorup durur
  end() { hatBirak(); yedek = false; clearInterval(timer); hls?.destroy(); hls = null; if (a) { a.pause(); a.removeAttribute('src'); } },
  volume(v) { seviye = v; ensure().volume = v; calar?.ses(v); },
};
