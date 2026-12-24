// Nur canlı hat: yayıncının sesini dinleyicilere anında dağıtır (gecikme bir saniye civarı).
//   wss://.../y/<yayın>  yayıncı: ilk ileti {"jwt":"..."}; Supabase o kişinin bu yayının sahibi olduğunu onaylarsa ses kabul edilir
//   wss://.../d/<yayın>  dinleyici: herkese açık, yalnızca alır
// Ses saklanmaz, kaydedilmez; son yarım saniyesi yeni bağlanan hemen duysun diye bellekte tutulur.
import { DurableObject } from 'cloudflare:workers';

const KIMLIK = /^\/([yd])\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const BAS = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };

export default {
  async fetch(istek, env) {
    const u = new URL(istek.url); const m = u.pathname.match(KIMLIK);
    if (!m) return new Response(u.pathname === '/' ? 'Nur canlı hat çalışıyor' : 'Bulunamadı', { status: u.pathname === '/' ? 200 : 404, headers: { ...BAS, 'Content-Type': 'text/plain; charset=utf-8' } });
    if (istek.headers.get('Upgrade') !== 'websocket' && (m[1] !== 'd' || istek.method !== 'GET')) return new Response('WebSocket gerekir', { status: 426, headers: BAS });
    return env.KANAL.get(env.KANAL.idFromName(m[2]), { locationHint: 'eeur' }).fetch(istek);
  },
};

const HALKA = 4;             // yeni bağlanana hemen verilen ileti sayısı (yaklaşık yarım saniye: dinleyicinin tamponu bir anda dolar)
const EN_BUYUK = 8192;       // tek iletinin en büyük boyu
const EN_COK_DINLEYEN = 1000; // bir yayının bu hattaki dinleyici sınırı; fazlası yedek yoldan dinler
const yolla = (w, x) => { try { w.send(x); return true; } catch { return false; } };
const kapat = (w, kod, neden) => { try { w.close(kod, neden); } catch { /* zaten kapalı */ } };

export class Kanal extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.halka = []; this.say = 0; }
  async fetch(istek) {
    if (istek.headers.get('Upgrade') !== 'websocket') return Response.json({ canli: this.yayinci() !== null }, { headers: BAS }); // eski yoldan dinleyen uygulama buradan yoklar
    const [, rol, yayin] = new URL(istek.url).pathname.match(KIMLIK); const [uc, w] = Object.values(new WebSocketPair());
    if (rol === 'y') { this.ctx.acceptWebSocket(w, ['y']); w.serializeAttachment({ rol, yayin, ok: false, at: Date.now() }); }
    else {
      const l = this.ctx.getWebSockets('d'); if (l.length >= EN_COK_DINLEYEN) return new Response('Hat dolu', { status: 503, headers: BAS });
      this.ctx.acceptWebSocket(w, ['d']); w.serializeAttachment({ rol, n: this.say }); yolla(w, JSON.stringify({ t: 'selam', canli: this.yayinci() !== null }));
      for (const p of this.halka) yolla(w, p);
    }
    return new Response(null, { status: 101, webSocket: uc });
  }
  yayinci() { return this.ctx.getWebSockets('y').find((w) => w.deserializeAttachment()?.ok) ?? null; }
  async webSocketMessage(w, x) {
    const a = w.deserializeAttachment(); if (!a) return;
    if (a.rol === 'd') { if (typeof x === 'string' && x.length < 24) w.serializeAttachment({ ...a, n: this.say }); return; } // dinleyicinin "buradayım" iletisi
    if (typeof x === 'string') { if (!a.ok) await this.tani(w, a, x); return; }
    if (!a.ok) return; if (x.byteLength > EN_BUYUK || x.byteLength < 12) return;
    this.halka.push(x); if (this.halka.length > HALKA) this.halka.shift(); const n = ++this.say;
    const eski = n % 100 === 0; // yavaş kalan dinleyici belleği doldurmasın: 60 saniyedir haber vermeyen düşürülür
    for (const d of this.ctx.getWebSockets('d')) { if (eski && n - (d.deserializeAttachment()?.n ?? 0) > 600) { kapat(d, 4008, 'yavas'); continue; } yolla(d, x); }
  }
  /** Yayıncıyı Supabase'e sorar: bu yayın gerçekten onun mu ve hâlâ açık mı? */
  async tani(w, a, x) {
    let jwt = ''; try { jwt = String(JSON.parse(x).jwt ?? ''); } catch { /* bozuk ileti */ }
    let ok = false, gecici = false;
    if (jwt.length > 20 && jwt.length < 6000) try {
      const r = await fetch(`${this.env.SUPABASE_URL}/rest/v1/rpc/yayin_izni`, { method: 'POST', headers: { apikey: this.env.SUPABASE_KEY, Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_stream: a.yayin }), signal: AbortSignal.timeout(6000) });
      ok = r.ok && (await r.json()) === true; gecici = r.status >= 500;
    } catch { gecici = true; }
    if (!ok) { yolla(w, JSON.stringify({ t: gecici ? 'bekle' : 'red' })); kapat(w, gecici ? 4013 : 4003, gecici ? 'sorulamadı' : 'yetki yok'); return; }
    for (const y of this.ctx.getWebSockets('y')) if (y !== w && y.deserializeAttachment()?.ok) kapat(y, 4009, 'baska yerden yayin');
    this.halka = []; w.serializeAttachment({ ...a, ok: true }); yolla(w, JSON.stringify({ t: 'tamam' })); this.haber({ t: 'basladi' });
  }
  haber(o) { const s = JSON.stringify(o); for (const d of this.ctx.getWebSockets('d')) yolla(d, s); }
  webSocketClose(w, kod) { const a = w.deserializeAttachment(); if (a?.ok && !this.ctx.getWebSockets('y').some((y) => y !== w && y.deserializeAttachment()?.ok)) { this.halka = []; this.haber({ t: 'ara' }); } kapat(w, kod === 1005 || kod === 1006 ? 1000 : kod, ''); }
  webSocketError(w) { this.webSocketClose(w, 1011); }
}
