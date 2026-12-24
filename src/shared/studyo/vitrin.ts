import { db } from '../api';
import { dinleDurum, dinleOlcu, durum, sahneye } from './motor';
import { ayarOku, type Ayar, type Durum, type Olcu, type ProfilAd, type UygDurum } from './tur';

// Konsolun görünen hâlini (kaydırıcılar, düğmeler, göstergeler) TikTok gibi programlara verilen sayfaya (Sahne.tsx) taşır.
// Konsol yalnızca o sayfa açıkken gönderir. Buradan yazı gitmez: kanalın adı, çalan parça ve sohbet sunucudan okunur.
type Hal = { a: Ayar; pr: ProfilAd; or: boolean; k: boolean; c: boolean; u: boolean; h: boolean; kl: number; kt: boolean; g: string | null };
type Goz = Pick<Olcu, 'm' | 'v' | 'c' | 'anlik' | 'konusuyor' | 'algi' | 'kayit' | 'uyg' | 'odak'>;
const hal = (): Hal => { const d = durum(); return { a: d.ayar, pr: d.profil, or: d.ayar.kanal.ortam.acik, k: d.konus, c: d.caliyor, u: d.uygulama, h: d.hazir, kl: d.kalite, kt: d.kayitta, g: d.gorsel }; };
const y3 = (x: number) => Math.round(x * 1000) / 1000;
/** Konsol ekranı açıkken çalışır. Dönen işlev kapatır. */
export function vitrinAc(kanal: string) {
  let son = 0, gitti = '', bagli = false, t: ReturnType<typeof setTimeout> | undefined, oAn = 0, oGitti = ''; const k = db.channel('vitrin-' + kanal); const bakan = () => bagli && Date.now() - son < 45000;
  const yolla = () => { t = undefined; if (!bakan()) return; const p = hal(), y = JSON.stringify(p); if (y === gitti) return; gitti = y; void k.send({ type: 'broadcast', event: 'hal', payload: p }); };
  const degisti = () => { if (!t && bakan()) t = setTimeout(yolla, 150); };
  const birak = [dinleDurum(degisti), dinleOlcu((o) => { if (!bakan() || Date.now() - oAn < 330) return; const p: Goz = { m: y3(o.m), v: y3(o.v), c: y3(o.c), anlik: Math.round(o.anlik), konusuyor: o.konusuyor, algi: o.algi, kayit: Math.floor(o.kayit / 1000) * 1000, uyg: o.uyg, odak: o.odak }; const y = JSON.stringify(p); if (y === oGitti) return; oGitti = y; oAn = Date.now(); void k.send({ type: 'broadcast', event: 'olcu', payload: p }); })];
  k.on('broadcast', { event: 'iste' }, () => { son = Date.now(); gitti = oGitti = ''; degisti(); }).subscribe((s) => { bagli = s === 'SUBSCRIBED'; });
  return () => { birak.forEach((f) => f()); clearTimeout(t); void db.removeChannel(k); };
}
/** Sahne sayfası: konsolun hâlini ister, geldikçe göstergelere koyar. Gelen her alan denetlenir. Konsol kapanınca (40 saniye cevap gelmezse) haber verir. */
export function vitrinIzle(kanal: string, konsol: (acik: boolean) => void) {
  let son = 0; const k = db.channel('vitrin-' + kanal); const n = (x: unknown, ust: number) => (typeof x === 'number' && isFinite(x) ? Math.max(0, Math.min(ust, x)) : 0); let goz: Partial<Olcu> | null = null;
  k.on('broadcast', { event: 'hal' }, ({ payload }) => { const h = (payload ?? {}) as Partial<Hal>; const pr: ProfilAd = h.pr === 'sohbet' || h.pr === 'kuran' ? h.pr : 'muzik', a = ayarOku(h.a, pr); a.kanal.ortam.acik = h.or === true;
    const p: Partial<Durum> = { profil: pr, ayar: a, hazir: h.h === true, konus: h.k === true, mikAcik: h.k === true, caliyor: h.c === true, uygulama: h.u === true, kayitta: h.kt === true, kalite: h.kl === 48 || h.kl === 96 ? h.kl : 64, gorsel: typeof h.g === 'string' && /^(hazir:[a-z0-9-]{1,30}|[0-9a-f-]{36}\/[\w.-]{1,90})$/.test(h.g) ? h.g : null }; son = Date.now(); konsol(true); sahneye(p); })
    .on('broadcast', { event: 'olcu' }, ({ payload }) => { const o = (payload ?? {}) as Partial<Goz>; const uyg: UygDurum = o.uyg === 'geliyor' || o.uyg === 'bekliyor' || o.uyg === 'izinsiz' ? o.uyg : 'kapali'; goz = { m: n(o.m, 1), v: n(o.v, 1), c: n(o.c, 1), anlik: n(o.anlik, 100), konusuyor: o.konusuyor === true, algi: o.algi === true, kayit: n(o.kayit, 864e5), uyg, odak: o.odak !== false }; })
    .subscribe((s) => { if (s === 'SUBSCRIBED') iste(); });
  const iste = () => { if (son && Date.now() - son > 40000) { son = 0; goz = null; konsol(false); sahneye(null, { m: 0, v: 0, c: 0, konusuyor: false, algi: false, uyg: 'kapali' }); } void k.send({ type: 'broadcast', event: 'iste', payload: {} }); }; const t = setInterval(iste, 15000), g = setInterval(() => { if (goz) sahneye(null, goz); }, 90); // göstergeler telefondaki gibi akıcı insin
  return () => { clearInterval(t); clearInterval(g); void db.removeChannel(k); };
}
