import { Mesaj } from '../api';
import { hatYayin } from '../hat.web';
import type { Yerli } from './yerliTur';
// Bilgisayar ve iPhone tarayıcısındaki ses mikseri. Karıştırma ve otomatik kısma public/ses/mikser.js içinde, telefondakiyle aynı hesapla yapılır.
// Yayın sesi AAC'ye çevrilir ve telefondakiyle aynı parçalar üretilir; dinleyen taraf yayının nereden geldiğini fark etmez.
const YOL = `${process.env.EXPO_BASE_URL ?? ''}/ses/`, SURUM = '150';
const var_ = typeof window !== 'undefined' && typeof AudioContext !== 'undefined' && typeof AudioWorkletNode !== 'undefined' && typeof Worker !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
const MOBIL = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const aboneler = new Map<string, Set<(e: never) => void>>();
const bildir = (ad: string, veri: Record<string, unknown>) => aboneler.get(ad)?.forEach((f) => f(veri as never));

// ---- Motor -------------------------------------------------------------------
let ctx: AudioContext | null = null, modul: Promise<void> | null = null, dugum: AudioWorkletNode | null = null, calisiyor = false, konus = false, ortam = false, uyariAcik = true, kulaklik = false, sonOlcu = 0;
const yolla = (m: Record<string, unknown>) => dugum?.port.postMessage(m);
/** Yayıncı kendi mikrofonunu dinlemez, gecikme önemsizdir: geniş tamponla ses kesilmez. */
const yeniCtx = () => { let c = new AudioContext({ latencyHint: 'playback' }); if (c.sampleRate !== 44100 && c.sampleRate !== 48000) { void c.close(); c = new AudioContext({ latencyHint: 'playback', sampleRate: 48000 }); } return c; };
const oturum = (tur: 'playback' | 'play-and-record') => { try { const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession; if (s) s.type = tur; } catch { /* yalnızca iPhone */ } };
/** Tarayıcı, sesi ancak bir dokunuştan sonra açar. İlk dokunuşta ses motoru ve iki müzik çalar uyandırılır. */
const uyandir = () => { if (!calisiyor || !ctx) return; if (ctx.state !== 'running') void ctx.resume().catch(() => {}); for (const e of calarlar) if (!e.acildi) { e.acildi = true; if (!e.k) { e.el.src = SESSIZ; void e.el.play().then(() => { if (!e.k) e.el.pause(); }).catch(() => { e.acildi = false; }); } } if (bekleyen && calarlar[ak]?.k) { bekleyen = false; void oynatEl(calarlar[ak]); } };
async function basla() {
  if (calisiyor) return; const c = (ctx ??= yeniCtx()); modul ??= c.audioWorklet.addModule(`${YOL}mikser.js?v=${SURUM}`); try { await modul; } catch (e) { modul = null; throw e; }
  const d = new AudioWorkletNode(c, 'nur-mikser', { numberOfInputs: 5, numberOfOutputs: 1, outputChannelCount: [2] }); d.connect(c.destination); dugum = d; d.port.onmessage = posta; d.onprocessorerror = () => bildir('hata', { nerede: 'mikser', mesaj: 'ses iş parçacığı durdu' });
  if (!calarlar.length) calarlar = [calar(c), calar(c)]; calarlar.forEach((x) => x.dugum.connect(d, 0, 0)); konus = false; ortam = false; calisiyor = true; sonOlcu = 0; oturum('playback'); if (c.state !== 'running') void c.resume().catch(() => {});
  ['pointerup', 'touchend', 'keydown'].forEach((a) => window.addEventListener(a, uyandir, true)); document.addEventListener('visibilitychange', gorunum); navigator.mediaDevices.addEventListener?.('devicechange', kulaklikBak); window.addEventListener('beforeunload', cikis); void kulaklikBak(); void ekranAcik(); sekmeKilidi();
  c.onstatechange = () => { if (calisiyor && c.state !== 'running' && !document.hidden) void c.resume().catch(() => {}); };
}
async function durdur() {
  if (!calisiyor) return; konus = false; ortam = false; await uygulamaKapat(null); await yayinDurdur(); await kayitDurdur(); calisiyor = false; mikKapat(); calarlar.forEach((x) => { bosalt(x); x.dugum.disconnect(); }); efektSus(); yolla({ dur: true }); dugum?.disconnect(); dugum = null; void ctx?.suspend().catch(() => {}); birakKilit?.(); birakKilit = null; void uyanik?.release().catch(() => {}); uyanik = null;
  ['pointerup', 'touchend', 'keydown'].forEach((a) => window.removeEventListener(a, uyandir, true)); document.removeEventListener('visibilitychange', gorunum); navigator.mediaDevices.removeEventListener?.('devicechange', kulaklikBak); window.removeEventListener('beforeunload', cikis); if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
}
const gorunum = () => { if (!document.hidden) { uyandir(); void ekranAcik(); } };
/** Yayın masası açıkken ekran kendiliğinden kapanmaz (iPhone'da ekran kapanınca tarayıcı sesi durdurur). Sekme arkadayken tarayıcı sayfayı uyutmasın diye kilit tutulur. */
let uyanik: WakeLockSentinel | null = null, birakKilit: (() => void) | null = null;
const ekranAcik = async () => { try { if (calisiyor && !uyanik && !document.hidden) { uyanik = await navigator.wakeLock.request('screen'); uyanik.addEventListener('release', () => { uyanik = null; }); } } catch { /* desteklemiyor */ } };
const sekmeKilidi = () => { if (!birakKilit) void navigator.locks?.request('nur-yayin', { mode: 'shared' }, () => new Promise<void>((r) => { birakKilit = r; })).catch(() => {}); };
/** Yayındayken sekme yanlışlıkla kapanmasın. */
const cikis = (e: BeforeUnloadEvent) => { if (yayin || kayit) { e.preventDefault(); e.returnValue = ''; } };
const kulaklikBak = async () => { try { const l = (await navigator.mediaDevices.enumerateDevices()).filter((x) => x.kind === 'audiooutput'); const v = l.find((x) => x.deviceId === 'default') ?? l[0]; const k = !!v?.label && /head|kulak|ear|buds|airpods/i.test(v.label); if (k !== kulaklik) { kulaklik = k; yolla({ kulaklik }); } } catch { /* ad görünmüyorsa kulaklık yok sayılır */ } };
type Olc = { m: number; v: number; u: number; o: number; e: number; c: number; anlik: number; konus: boolean; acikMik: boolean; konusuyor: boolean; algi: boolean; ham: number; esik: number; uygSes: number };
function posta({ data }: MessageEvent<{ pcm?: ArrayBuffer; olcu?: Olc }>) {
  if (data.pcm) { yayin?.ver(data.pcm.slice(0)); kayit?.ver(data.pcm); return; } if (!data.olcu) return; const n = Date.now(); if (sonOlcu && n - sonOlcu > 5000) bildir('dondu', { ms: n - sonOlcu }); sonOlcu = n; const { uygSes, ...o } = data.olcu, x = calarlar[ak];
  bildir('olcu', { ...o, konus, acikMik: !!mikAkis, caliyor: caliyor || yukleniyor, konum: x?.k ? x.el.currentTime * 1000 : 0, sure: x?.k && isFinite(x.el.duration) ? x.el.duration * 1000 : 0, kulaklik, kayit: kayitBas ? n - kayitBas : 0, uyg: !uyg ? 'kapali' : uygSes < 3000 ? 'geliyor' : 'bekliyor', odak: true });
}

// ---- Müzik: iki çalar, sıradaki parça önceden hazırlanır ----------------------
/** ister: çalması isteniyor. Telefon araya girip duraklatırsa (mikrofon açılışı, çağrı) kendiliğinden sürdürülür. */
type Calar = { el: HTMLAudioElement; dugum: MediaElementAudioSourceNode; k: string | null; acildi: boolean; ister: boolean; dene: number };
const SESSIZ = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';
let calarlar: Calar[] = [], ak = 0, caliyor = false, yukleniyor = false, bekleyen = false;
/** Kısa süreli beklemede (tarayıcı veri beklerken) kanal kapatılmaz: müzik geldiği an, yeniden açılma beklenmeden sürer. */
const akis = (c: boolean, y: boolean) => { caliyor = c; yukleniyor = y; yolla({ akiyor: c || y }); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = c || y ? 'playing' : 'paused'; };
function calar(c: AudioContext): Calar {
  const el = new Audio(); el.crossOrigin = 'anonymous'; el.preload = 'auto'; const x: Calar = { el, dugum: c.createMediaElementSource(el), k: null, acildi: false, ister: false, dene: 0 }; const ben = () => x.k !== null && calarlar[ak] === x;
  el.addEventListener('playing', () => { if (!ben()) return; setTimeout(() => { if (!el.paused) x.dene = 0; }, 8000); akis(true, false); bildir('parca', { durum: 'caliyor' }); });
  el.addEventListener('pause', () => { if (!ben() || el.ended || !el.paused) return; if (x.ister && x.dene < 6) { x.dene++; akis(false, true); setTimeout(() => { if (ben() && x.ister && el.paused) void oynatEl(x); }, 60 + x.dene * 120); return; } akis(false, false); bildir('parca', { durum: 'durdu' }); });
  el.addEventListener('waiting', () => { if (!ben() || el.paused) return; akis(false, true); bildir('parca', { durum: 'yukleniyor' }); });
  el.addEventListener('ended', () => { if (!ben()) return; const y = calarlar[1 - ak]; akis(false, false); if (y.k) { bosalt(x); ak = 1 - ak; bildir('parca', { durum: 'gecti', kimlik: y.k }); void oynatEl(y); } else bildir('parca', { durum: 'bitti' }); });
  el.addEventListener('error', () => { if (!ben()) { if (x.k) bosalt(x); return; } akis(false, false); bildir('parca', { durum: 'hata', mesaj: el.error?.message ?? 'okunamadı', kimlik: x.k }); });
  return x;
}
const bosalt = (x: Calar) => { x.k = null; x.ister = false; x.el.pause(); x.el.removeAttribute('src'); x.el.load(); };
const kur = (x: Calar, url: string, kimlik: string) => { x.k = kimlik; x.el.src = url; x.el.load(); };
async function oynatEl(x: Calar) { yukleniyor = true; x.ister = true; try { await x.el.play(); } catch (e) { if ((e as Error).name === 'NotAllowedError') { bekleyen = true; x.ister = false; akis(false, false); bildir('parca', { durum: 'durdu' }); } } }
function cal(url: string, kimlik: string, konum: number, oynasin: boolean) {
  const x = calarlar[ak], y = calarlar[1 - ak]; if (!x) return; bekleyen = false; x.k = null; x.ister = false; x.dene = 0; x.el.pause(); if (y.k) bosalt(y); kur(x, url, kimlik); akis(false, oynasin);
  if (konum > 500) { const f = () => { x.el.removeEventListener('loadedmetadata', f); if (x.k === kimlik) x.el.currentTime = konum / 1000; }; x.el.addEventListener('loadedmetadata', f); } if (oynasin) void oynatEl(x);
}
function sonraki(url: string | null, kimlik: string | null) { const y = calarlar[1 - ak]; if (!y || (kimlik && y.k === kimlik && y.el.src === url)) return; if (url && kimlik) kur(y, url, kimlik); else if (y.k) bosalt(y); }
function oynat(ac: boolean) { const x = calarlar[ak]; if (!x?.k) return; bekleyen = false; if (ac) { x.dene = 0; void oynatEl(x); } else { x.ister = false; x.el.pause(); } }

// ---- Mikrofon: kapalıyken aygıt da kapalıdır -----------------------------------
let mikAkis: MediaStream | null = null, mikDugum: MediaStreamAudioSourceNode | null = null, mikSira: Promise<void> = Promise.resolve(), gurultu = true, yankiEngel = true;
const mikKapat = () => { if (!mikAkis) return; yolla({ mik: false }); mikDugum?.disconnect(); mikDugum = null; mikAkis.getTracks().forEach((t) => { t.onended = null; t.stop(); }); mikAkis = null; oturum('playback'); };
const istek = () => ({ audio: { echoCancellation: yankiEngel, noiseSuppression: gurultu, autoGainControl: false, channelCount: 1 }, video: false });
const mikDenetle = () => (mikSira = mikSira.then(async () => {
  if (!konus && !ortam) { mikKapat(); return; } if (mikAkis || !calisiyor || !ctx || !dugum) return;
  try {
    oturum('play-and-record'); const s = await navigator.mediaDevices.getUserMedia(istek()); if (!(konus || ortam) || !dugum) { s.getTracks().forEach((t) => t.stop()); return; }
    mikAkis = s; mikDugum = ctx.createMediaStreamSource(s); mikDugum.connect(dugum, 0, 2); yolla({ mik: true }); if (ctx.state !== 'running') void ctx.resume().catch(() => {}); void kulaklikBak(); bildir('mikrofon', { acik: true });
    s.getAudioTracks()[0].onended = () => { mikKapat(); konus = false; ortam = false; yolla({ konus: false }); bildir('mikrofon', { acik: false, hata: 'mikrofonun bağlantısı kesildi' }); };
  } catch (e) { konus = false; ortam = false; yolla({ konus: false }); oturum('playback'); const ad = (e as Error).name; bildir('mikrofon', { acik: false, hata: ad === 'NotAllowedError' ? 'izin verilmedi' : ad === 'NotFoundError' ? 'mikrofon bulunamadı' : ad === 'NotReadableError' ? 'başka uygulama kullanıyor' : ad }); }
}));
export async function mikIzni() {
  const p = await Promise.resolve(navigator.permissions?.query({ name: 'microphone' as PermissionName })).catch(() => null);
  if (p?.state === 'denied') throw new Mesaj('Mikrofon izni kapalı. Adres çubuğundaki simgeye dokun ve mikrofona izin ver.'); // sorulmadıysa tarayıcı KONUŞ'a basınca kendi sorar
}

// ---- Başka sekmenin sesi (bilgisayar): tarayıcının kendi paylaşım penceresiyle -----
let uyg: MediaStream | null = null, uygDugum: MediaStreamAudioSourceNode | null = null;
async function uygulamaAc(): Promise<string | null> {
  if (!ctx || !dugum) return 'masa kapalı'; await uygulamaKapat(null); let s: MediaStream;
  try { s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, systemAudio: 'include', selfBrowserSurface: 'exclude' } as DisplayMediaStreamOptions); } catch (e) { return (e as Error).name === 'NotAllowedError' ? 'vazgeçildi' : (e as Error).message; }
  const a = s.getAudioTracks()[0]; if (!a) { s.getTracks().forEach((t) => t.stop()); return 'pencerede “Sekme sesini de paylaş” seçilmedi'; }
  s.getVideoTracks().forEach((t) => { t.enabled = false; }); uyg = s; uygDugum = ctx.createMediaStreamSource(new MediaStream([a])); // görüntü hiç kullanılmaz, yalnızca açık tutulur: kapatılırsa tarayıcı paylaşımı bitirebilir
  uygDugum.connect(dugum, 0, 1); a.onended = () => void uygulamaKapat('sistem'); oynat(false); return null;
}
async function uygulamaKapat(neden: string | null) { if (!uyg) return; uygDugum?.disconnect(); uygDugum = null; uyg.getTracks().forEach((t) => { t.onended = null; t.stop(); }); uyg = null; bildir('uygulama', { acik: false, neden }); }

// ---- Kısa sesler ---------------------------------------------------------------
const sesler: Record<string, string> = { gecis: 'efekt_gecis', ney: 'efekt_ney', kudum: 'efekt_kudum', su: 'efekt_su', kus: 'efekt_kus', mesaj: 'uyari_mesaj', istek: 'uyari_istek' }, bellek = new Map<string, Promise<AudioBuffer>>(); let calanlar: AudioBufferSourceNode[] = [];
async function efekt(ad: string) {
  const c = ctx, y = sesler[ad], uyari = ad === 'mesaj' || ad === 'istek'; if (!c || !dugum || !y || (uyari && !uyariAcik)) return; if (!bellek.has(ad)) bellek.set(ad, fetch(`${YOL}${y}.mp3`).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)));
  try { const b = await bellek.get(ad)!; if (!dugum) return; const n = c.createBufferSource(); n.buffer = b; n.connect(dugum, 0, uyari ? 4 : 3); n.onended = () => { n.disconnect(); calanlar = calanlar.filter((x) => x !== n); }; if (!uyari) calanlar.push(n); n.start(); } catch { bellek.delete(ad); }
}
const efektSus = () => { calanlar.forEach((n) => { try { n.stop(); } catch { /* bitmiş */ } }); calanlar = []; };

// ---- AAC kodlayıcı (ayrı iş parçacığı) --------------------------------------------
type Paket = { encodedData: ArrayBuffer }; type Yanit = { id: number; success: boolean; error?: unknown; data: { ctx: number; extradata: ArrayBuffer; packets: Paket[] } };
let isci: Worker | null = null, isNo = 0; const isler = new Map<number, (y: Yanit) => void>();
const kodla = (type: string, data: Record<string, unknown>, tasi: Transferable[] = []) => new Promise<Yanit['data']>((tamam, olmadi) => {
  if (!isci) { isci = new Worker(`${YOL}aac.js?v=${SURUM}`); isci.onmessage = (e: MessageEvent<Yanit>) => { const f = isler.get(e.data.id); isler.delete(e.data.id); f?.(e.data); }; isci.onerror = () => { isci?.terminate(); isci = null; const l = [...isler.values()]; isler.clear(); l.forEach((f) => f({ id: 0, success: false, error: new Error('kodlayıcı açılamadı') } as Yanit)); }; }
  const id = ++isNo; isler.set(id, (y) => (y.success ? tamam(y.data) : olmadi(y.error instanceof Error ? y.error : new Error('kodlanamadı')))); isci.postMessage({ id, command: { type, data } }, tasi);
});
/** Karışmış sesi (1024 örneklik, çift kanal) sırayla AAC karelerine çevirir. */
class Kodlayici {
  ozel: Uint8Array = new Uint8Array(0); private kod: Promise<number>; private n = 0; private sira: Promise<void>; private acik = true;
  constructor(bit: number, readonly SR: number, private kare: (k: Uint8Array) => void) { this.kod = kodla('init', { numberOfChannels: 2, sampleRate: SR, bitrate: bit }).then((y) => { this.ozel = new Uint8Array(y.extradata); return y.ctx; }); this.sira = this.kod.then(() => {}); this.sira.catch((e) => this.hata(e)); }
  private hata(e: unknown) { if (this.acik) { this.acik = false; bildir('hata', { nerede: 'kodlayici', mesaj: (e as Error)?.message }); } }
  ver(b: ArrayBuffer) { if (!this.acik) return; const pts = this.n++ * 1024; this.sira = this.sira.then(async () => { const c = await this.kod; const y = await kodla('encode', { ctx: c, audioData: b, timestamp: pts }, [b]); y.packets.forEach((p) => this.kare(new Uint8Array(p.encodedData))); }); this.sira.catch((e) => this.hata(e)); }
  async bitir() { if (!this.acik) return; this.acik = false; await this.sira.catch(() => {}); try { const y = await kodla('flush', { ctx: await this.kod }); y.packets.forEach((p) => this.kare(new Uint8Array(p.encodedData))); } catch { /* son kareler */ } }
}
const birlestir = (l: Uint8Array[]) => { const o = new Uint8Array(l.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
const pcmAyar = () => yolla({ pcm: !!(yayin || kayit) });

// ---- Yayın: süresini sunucunun belirlediği parçalar; canlı hat açıksa aynı kareler oraya da anında gider ----
const hat = hatYayin((durum) => bildir('hat', { durum }));
let yayin: Kodlayici | null = null, dilimNo = 0; const dilimler = new Map<string, Uint8Array>();
export const dilimOku = async (yol: string): Promise<ArrayBuffer> => { const b = dilimler.get(yol); if (!b) throw new Error('parça yok'); return b.slice().buffer as ArrayBuffer; };
export const dilimSil = (yol: string) => { dilimler.delete(yol); };
export const bildirimIzni = async () => {};
/** HLS'in istediği zaman damgası (ID3 PRIV, 90 kHz). */
const damga = (sn: number) => { const o = new Uint8Array(73); o.set([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 63, 0x50, 0x52, 0x49, 0x56, 0, 0, 0, 53, 0, 0]); o.set(new TextEncoder().encode('com.apple.streaming.transportStreamTimestamp'), 20); let t = Math.round(sn * 90000) % 8589934592; for (let i = 72; i >= 65; i--) { o[i] = t % 256; t = Math.floor(t / 256); } return o; };
const adts = (k: Uint8Array, SR: number) => { const u = k.length + 7, h = new Uint8Array(u); h.set([0xff, 0xf1, (1 << 6) | ((SR === 48000 ? 3 : 4) << 2), (2 << 6) | (u >> 11), (u >> 3) & 255, ((u & 7) << 5) | 0x1f, 0xfc]); h.set(k, 7); return h; };
async function yayinBasla(bit: number, dilimMs: number) {
  await yayinDurdur(false); const SR = ctx!.sampleRate; let l: Uint8Array[] = [], toplam = 0; const boy = Math.round(Math.max(500, Math.min(6000, dilimMs)) * SR / 1024000);
  const kes = () => { const ad = `dilim-${dilimNo++}`; dilimler.set(ad, birlestir([damga(toplam * 1024 / SR), ...l])); if (dilimler.size > 40) dilimler.delete(dilimler.keys().next().value!); const ms = Math.floor(l.length * 1024000 / SR); toplam += l.length; l = []; bildir('dilim', { yol: ad, ms }); };
  const y = new Kodlayici(bit, SR, (k) => { const a = adts(k, SR); hat.ver(a); l.push(a); if (l.length >= boy) kes(); }); yayin = y; yayinSon = () => { if (l.length > 12) kes(); }; pcmAyar();
}
let yayinSon: (() => void) | null = null;
async function yayinDurdur(hatDa = true) { if (hatDa) hat.kapat(); const y = yayin; if (!y) return; yayin = null; pcmAyar(); await y.bitir(); yayinSon?.(); yayinSon = null; }

// ---- Kayıt: m4a dosyası olarak indirilir --------------------------------------------
let kayit: Kodlayici | null = null, kayitBas = 0, parcalar: Blob[] = [], tampon: Uint8Array[] = [], boylar: number[] = [];
const paketle = () => { if (tampon.length) { parcalar.push(new Blob(tampon as BlobPart[])); tampon = []; } };
async function kayitBasla(bit: number) { await kayitDurdur(); parcalar = []; tampon = []; boylar = []; kayit = new Kodlayici(bit, ctx!.sampleRate, (k) => { boylar.push(k.length); tampon.push(k); if (tampon.length > 800) paketle(); }); kayitBas = Date.now(); pcmAyar(); return 'kayit'; }
async function kayitDurdur(): Promise<string | null> { const x = kayit; if (!x) return null; kayit = null; kayitBas = 0; pcmAyar(); await x.bitir(); paketle(); if (!boylar.length) return null; const u = URL.createObjectURL(new Blob([m4aBasi(boylar, x.ozel, x.SR) as BlobPart, ...parcalar], { type: 'audio/mp4' })); parcalar = []; return u; }
async function kayitSakla(yol: string, ad: string) { const a = document.createElement('a'); a.href = yol; a.download = `${ad}.m4a`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(yol), 60000); return 'İndirilenler'; }
/** Tek ses izli m4a dosyasının başı; ardından ham AAC kareleri gelir. */
export function m4aBasi(boy: number[], ozel: Uint8Array, SR: number): Uint8Array {
  const u32 = (...x: number[]) => { const o = new Uint8Array(x.length * 4), d = new DataView(o.buffer); x.forEach((v, i) => d.setUint32(i * 4, v >>> 0)); return o; }, u16 = (...x: number[]) => Uint8Array.from(x.flatMap((v) => [v >> 8 & 255, v & 255])), yaz = (s: string) => new TextEncoder().encode(s), kutu = (ad: string, ...x: Uint8Array[]) => { const g = birlestir(x); return birlestir([u32(g.length + 8), yaz(ad), g]); };
  const n = boy.length, sure = n * 1024, veri = boy.reduce((a, b) => a + b, 0), mat = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000), tan = (t: number, ...x: Uint8Array[]) => { const g = birlestir(x); return birlestir([Uint8Array.of(t, 0x80, 0x80, 0x80, g.length), g]); }, bit = Math.round(veri * 8 * SR / sure);
  const esds = kutu('esds', u32(0), tan(3, u16(1), Uint8Array.of(0), tan(4, Uint8Array.of(0x40, 0x15, 0, 0, 0), u32(bit, bit), tan(5, ozel)), tan(6, Uint8Array.of(2))));
  const moov = (ofs: number) => kutu('moov', kutu('mvhd', u32(0, 0, 0, SR, sure, 0x10000), u16(0x0100, 0), u32(0, 0), mat, u32(0, 0, 0, 0, 0, 0, 2)), kutu('trak', kutu('tkhd', u32(7, 0, 0, 1, 0, sure, 0, 0), u16(0, 0, 0x0100, 0), mat, u32(0, 0)),
    kutu('mdia', kutu('mdhd', u32(0, 0, 0, SR, sure), u16(0x55c4, 0)), kutu('hdlr', u32(0, 0), yaz('soun'), u32(0, 0, 0), Uint8Array.of(0)), kutu('minf', kutu('smhd', u32(0, 0)), kutu('dinf', kutu('dref', u32(0, 1), kutu('url ', u32(1)))),
      kutu('stbl', kutu('stsd', u32(0, 1), kutu('mp4a', u32(0), u16(0, 1), u32(0, 0), u16(2, 16, 0, 0), u32(SR * 65536), esds)), kutu('stts', u32(0, 1, n, 1024)), kutu('stsc', u32(0, 1, 1, n, 1)), kutu('stsz', u32(0, 0, n), u32(...boy)), kutu('stco', u32(0, 1, ofs)))))));
  const bas = kutu('ftyp', yaz('M4A '), u32(0), yaz('M4A mp42isom')), m = moov(0).length; return birlestir([bas, moov(bas.length + m + 8), u32(veri + 8), yaz('mdat')]);
}

// ---- Konsolun kullandığı arayüz -------------------------------------------------------
const mikser: Yerli = {
  basla, durdur, calisiyor: () => calisiyor, yayinBasla, yayinDurdur: () => yayinDurdur(), hatAc: (u, j) => hat.ac(u, j), hatKapat: () => hat.kapat(), kayitBasla, kayitDurdur, kayitSakla,
  kanal: (ad, acik, ses) => { yolla({ kanal: ad, acik, ses }); if (ad === 'uyari') uyariAcik = acik; if (ad === 'ortam' && acik !== ortam) { ortam = acik; void mikDenetle(); } },
  konus: (ac) => { konus = ac; yolla({ konus: ac }); void mikDenetle(); }, acilSessiz: () => { konus = false; ortam = false; yolla({ acil: true, konus: false }); yolla({ kanal: 'ortam', acik: false, ses: 50 }); mikKapat(); bildir('durum', { neden: 'acil' }); },
  kisma: (kisAcik, kisSeviye) => yolla({ k: { kisAcik, kisSeviye } }), algilama: (akilli, hassas, atak, birak, bekle) => yolla({ k: { akilli, atak, birak, bekle }, hassas }),
  mikrofonAyari: (g, y, kapi, otoSes, yanki) => { yolla({ k: { kapi, otoSes, yanki } }); if (g !== gurultu || y !== yankiEngel) { gurultu = g; yankiEngel = y; if (mikAkis) { mikKapat(); void mikDenetle(); } } }, yerelSes: (yerel) => yolla({ yerel }),
  cal, sonraki, oynat, git: (ms) => { const x = calarlar[ak]; if (x?.k) x.el.currentTime = ms / 1000; }, sus: () => { calarlar.forEach((x) => { if (x.k) bosalt(x); }); akis(false, false); },
  parcaAdi: (ad) => { if (!('mediaSession' in navigator)) return; navigator.mediaSession.metadata = new MediaMetadata({ title: ad, artist: 'Nur Dini Sohbet' }); navigator.mediaSession.setActionHandler('nexttrack', () => bildir('kumanda', { ne: 'sonraki' })); navigator.mediaSession.setActionHandler('previoustrack', () => bildir('kumanda', { ne: 'onceki' })); navigator.mediaSession.setActionHandler('play', () => oynat(true)); navigator.mediaSession.setActionHandler('pause', () => oynat(false)); },
  efekt: (ad) => void efekt(ad), efektSus, uygulamaDestek: () => !MOBIL && /Chrom/.test(navigator.userAgent) && !!navigator.mediaDevices?.getDisplayMedia, uygulamaAc, uygulamaKapat: () => uygulamaKapat(null),
  pilSerbest: () => true, pilIste: async () => {}, xiaomi: () => false, pilSayfasi: async () => {}, yarimYayin: () => null,
  addListener: (ad, f) => { if (!aboneler.has(ad)) aboneler.set(ad, new Set()); aboneler.get(ad)!.add(f); return { remove: () => { aboneler.get(ad)?.delete(f); } }; },
};
export const M: Yerli | null = var_ ? mikser : null;
