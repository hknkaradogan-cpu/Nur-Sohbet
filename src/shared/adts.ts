// Büyüyen bir ADTS (AAC) kaydını, çerçeve sınırlarından kesip HLS parçalarına böler. Kayıt hiç durmadığı için kesinti olmaz.
const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
export type Segment = { ms: number; data: Uint8Array };

/** HLS "packed audio" için zorunlu zaman damgası (ID3 PRIV, 90 kHz, 33 bit). */
export function id3Timestamp(ms: number): Uint8Array {
  const owner = 'com.apple.streaming.transportStreamTimestamp';
  const out = new Uint8Array(73);
  out.set([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 63, 0x50, 0x52, 0x49, 0x56, 0, 0, 0, 53, 0, 0]);
  for (let i = 0; i < owner.length; i++) out[20 + i] = owner.charCodeAt(i);
  let t = Math.round(ms * 90) % 8589934592;
  for (let i = 72; i >= 65; i--) { out[i] = t % 256; t = Math.floor(t / 256); }
  return out;
}

export class AdtsSegmenter {
  private buf = new Uint8Array(0);
  private frames: Uint8Array[] = [];
  private samples = 0;
  private startMs = 0;
  private rate = 44100;
  private targetMs: number;
  constructor(targetMs = 4000) { this.targetMs = targetMs; }

  push(chunk: Uint8Array): Segment[] {
    const b = new Uint8Array(this.buf.length + chunk.length);
    b.set(this.buf); b.set(chunk, this.buf.length);
    const out: Segment[] = [];
    let p = 0;
    while (p + 7 <= b.length) {
      const rate = RATES[(b[p + 2] >> 2) & 15];
      const len = ((b[p + 3] & 3) << 11) | (b[p + 4] << 3) | (b[p + 5] >> 5);
      if (b[p] !== 0xff || (b[p + 1] & 0xf6) !== 0xf0 || !rate || len < 8) { p++; continue; }
      if (p + len > b.length) break;
      this.rate = rate;
      this.frames.push(b.slice(p, p + len));
      this.samples += 1024;
      p += len;
      if ((this.samples * 1000) / rate >= this.targetMs) out.push(this.cut());
    }
    this.buf = b.slice(p);
    return out;
  }
  flush(): Segment | null { return this.samples * 1000 / this.rate >= 250 ? this.cut() : null; }

  private cut(): Segment {
    const ms = (this.samples * 1000) / this.rate;
    const head = id3Timestamp(this.startMs);
    const data = new Uint8Array(this.frames.reduce((n, f) => n + f.length, head.length));
    data.set(head);
    let o = head.length;
    for (const f of this.frames) { data.set(f, o); o += f.length; }
    this.startMs += ms; this.frames = []; this.samples = 0;
    return { ms: Math.round(ms), data };
  }
}
