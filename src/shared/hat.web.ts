// Canlı hattın tarayıcı uçları. İleti biçimi telefondakiyle aynıdır (modules/nur-mikser, Hat.kt): 'N', sürüm, oturum (2), ileti no (4), kare no (4), ADTS kareleri.
const BASLIK = 12, KARE = 5;
export type HatDurum = 'bagli' | 'koptu' | 'red' | 'baska';
/** Yayıncı ucu: ses kareleri anında dağıtıcıya gider. Ağ tıkanırsa birikmez, atlanır. */
export function hatYayin(haber: (d: HatDurum) => void) {
  let ws: WebSocket | null = null, hazir = false, kusak = 0, no = 0, kareNo = 0, oturum = 0, l: Uint8Array[] = [];
  const kapat = () => { kusak++; hazir = false; l = []; const w = ws; ws = null; try { w?.close(1000); } catch { /* kapalı */ } };
  return { kapat,
    ac(url: string, jeton: string) {
      kapat(); const k = kusak; let w: WebSocket; try { w = new WebSocket(url); } catch { haber('koptu'); return; } ws = w; w.onopen = () => w.send(JSON.stringify({ jwt: jeton }));
      w.onmessage = (e) => { if (k !== kusak || typeof e.data !== 'string' || !e.data.includes('"tamam"')) return; hazir = true; oturum = 1 + Math.floor(Math.random() * 65534); no = 0; l = []; haber('bagli'); };
      w.onclose = (e) => { if (k !== kusak) return; kusak++; hazir = false; ws = null; haber(e.code === 4003 ? 'red' : e.code === 4009 ? 'baska' : 'koptu'); };
    },
    ver(kare: Uint8Array) {
      kareNo++; if (!hazir || !ws) return; l.push(kare); if (l.length < KARE) return;
      const o = new Uint8Array(BASLIK + l.reduce((a, x) => a + x.length, 0)), g = new DataView(o.buffer); o[0] = 78; o[1] = 1; g.setUint16(2, oturum); g.setUint32(4, no++); g.setUint32(8, kareNo - KARE); let i = BASLIK; for (const x of l) { o.set(x, i); i += x.length; } l = [];
      if (ws.bufferedAmount < 24000) ws.send(o);
    } };
}
const HIZ = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000];
/** iPhone, ekran kilitlenince bu yolla çalan sesi durdurur; orada kilit ekranında da süren eski yol (HLS) kullanılır. */
const IOS = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
export const hatDinlenir = () => typeof WebSocket !== 'undefined' && typeof AudioContext !== 'undefined' && typeof AudioDecoder !== 'undefined' && !IOS;
/** Dinleyici ucu: gelen kareleri çözer, küçük bir tamponla art arda çalar. Tampon ağın durumuna göre kendini ayarlar. */
export class HatCalar {
  private ws: WebSocket | null = null; private coz: AudioDecoder | null = null; private kaz: GainNode; private acik = true; private deneme = 0; private oturum = -1; private sonNo = -1; private hiz = 0; private kanal = 0; private kare = 0;
  private bekleyen: AudioBuffer[] = []; private caliyor = false; private sonraki = 0; private hedef = 0.28; private iyi = 0; private ust = 0; private sonSes = Date.now(); private saat: ReturnType<typeof setInterval>; private son = '';
  constructor(private url: string, private ctx: AudioContext, ses: number, private haber: (d: 'caliyor' | 'bekliyor' | 'yok') => void) {
    this.kaz = ctx.createGain(); this.kaz.gain.value = ses; this.kaz.connect(ctx.destination); if (ctx.state !== 'running') void ctx.resume().catch(() => {}); this.baglan(); let n = 0;
    this.saat = setInterval(() => { if (++n % 10 === 0 && this.ws?.readyState === 1) this.ws.send('n'); if (Date.now() - this.sonSes > 5000) { this.sonSes = Date.now(); this.de('yok'); } if (this.caliyor && this.sonraki < this.ctx.currentTime) this.bosaldi(); }, 1000);
  }
  /** Şu an tamponda bekleyen ses, saniye. */
  get biriken() { return this.caliyor ? Math.max(0, this.sonraki - this.ctx.currentTime) : this.bekleyen.reduce((a, b) => a + b.duration, 0); }
  ses(v: number) { this.kaz.gain.value = v; }
  kapat() { this.acik = false; clearInterval(this.saat); try { this.ws?.close(1000); } catch { /* kapalı */ } try { this.coz?.close(); } catch { /* kapalı */ } this.kaz.disconnect(); }
  private de(d: 'caliyor' | 'bekliyor' | 'yok') { if (this.acik && this.son !== d) { this.son = d; this.haber(d); } }
  private baglan() {
    if (!this.acik) return; const w = new WebSocket(this.url); this.ws = w; w.binaryType = 'arraybuffer';
    w.onmessage = (e) => { if (typeof e.data === 'string') { if (e.data.includes('"selam"')) { this.deneme = 0; if (e.data.includes('"canli":false')) this.sonSes = Math.min(this.sonSes, Date.now() - 1500); } } else this.al(new Uint8Array(e.data as ArrayBuffer)); };
    w.onclose = () => { if (this.acik && this.ws === w) setTimeout(() => this.baglan(), Math.min(4000, 200 * 2 ** Math.min(this.deneme++, 5))); };
  }
  private al(x: Uint8Array) {
    if (x.length < BASLIK + 7 || x[0] !== 78) return; const g = new DataView(x.buffer, x.byteOffset, x.byteLength), o = g.getUint16(2), n = g.getUint32(4); if (o !== this.oturum) { this.oturum = o; this.sonNo = -1; } if (n <= this.sonNo) return; this.sonNo = n; this.sonSes = Date.now();
    for (let i = BASLIK; i + 7 <= x.length && x[i] === 0xff;) { const u = ((x[i + 3] & 3) << 11) | (x[i + 4] << 3) | (x[i + 5] >> 5); if (u < 8 || i + u > x.length) break; this.cozdur(x.subarray(i, i + u)); i += u; }
  }
  private cozdur(k: Uint8Array) {
    const hiz = HIZ[(k[2] >> 2) & 15] ?? 44100, kanal = ((k[2] & 1) << 2) | (k[3] >> 6) || 2;
    if (!this.coz || this.coz.state === 'closed' || hiz !== this.hiz || kanal !== this.kanal) { try { this.coz?.close(); } catch { /* kapalı */ } this.hiz = hiz; this.kanal = kanal; const c = new AudioDecoder({ output: (a) => this.cikti(a), error: () => { if (this.coz === c) this.coz = null; } }); c.configure({ codec: 'mp4a.40.2', sampleRate: hiz, numberOfChannels: kanal }); this.coz = c; }
    try { this.coz.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(this.kare++ * 1024e6 / hiz), data: k })); } catch { this.coz = null; }
  }
  private cikti(a: AudioData) {
    if (!this.acik) { a.close(); return; } const b = this.ctx.createBuffer(a.numberOfChannels, a.numberOfFrames, a.sampleRate); for (let i = 0; i < a.numberOfChannels; i++) a.copyTo(b.getChannelData(i) as Float32Array<ArrayBuffer>, { planeIndex: i, format: 'f32-planar' }); a.close();
    const simdi = this.ctx.currentTime; if (this.caliyor && this.sonraki < simdi + 0.004) this.bosaldi();
    if (!this.caliyor) { this.bekleyen.push(b); let t = this.bekleyen.reduce((q, x) => q + x.duration, 0); if (t < this.hedef) return; while (t > this.hedef + 0.15) t -= this.bekleyen.shift()!.duration; this.caliyor = true; this.sonraki = simdi + 0.02; this.iyi = simdi; this.ust = 0; const l = this.bekleyen; this.bekleyen = []; l.forEach((x) => this.koy(x, 1)); this.de('caliyor'); return; }
    // Gecikme denetimi: fazla biriken ses yüzde bir hızla eritilir, çok birikirse atlanır; uzun süre sorunsuzsa tampon küçülür
    const fazla = this.sonraki - simdi - this.hedef; if (fazla > 1.3) return; this.ust = fazla > 0.16 || (this.ust && fazla > 0.03) ? this.ust || simdi : 0; if (simdi - this.iyi > 45) { this.iyi = simdi; this.hedef = Math.max(0.22, this.hedef - 0.06); }
    this.koy(b, this.ust && simdi - this.ust > 1 ? 1.01 : 1);
  }
  private koy(b: AudioBuffer, oran: number) { const n = this.ctx.createBufferSource(); n.buffer = b; n.playbackRate.value = oran; n.connect(this.kaz); n.start(this.sonraki); this.sonraki += b.duration / oran; }
  private bosaldi() { this.caliyor = false; this.hedef = Math.min(1.5, this.hedef + 0.12); this.de('bekliyor'); }
}
