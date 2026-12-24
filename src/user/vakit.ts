import { dakikalar, kibleAcisi, yaz, yontemi, type VakitK } from './ezan/hesap';
export type Yer = { ad: string; bolge: string; lat: number; lon: number; tz: string; ulke: string; gps?: boolean };
export type Hesap = { asr?: string; duzeltme?: Partial<Record<VakitK, number>> };
export const ISTANBUL: Yer = { ad: 'İstanbul', bolge: 'Türkiye', lat: 41.0082, lon: 28.9784, tz: 'Europe/Istanbul', ulke: 'TR' };
export const SIRA: [VakitK, string][] = [['fajr', 'İmsak'], ['sunrise', 'Güneş'], ['dhuhr', 'Öğle'], ['asr', 'İkindi'], ['maghrib', 'Akşam'], ['isha', 'Yatsı']];
export type Vakit = { k: VakitK; ad: string; at: Date; saat: string };
/** Yerin kendi saatine göre gün, ay, yıl ve UTC farkı (saat). */
export function yerelGun(tz: string, t: Date) {
  try {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(t); const g = (x: string) => Number(p.find((a) => a.type === x)?.value); const h = g('hour') % 24;
    const fark = (Date.UTC(g('year'), g('month') - 1, g('day'), h, g('minute')) - Math.floor(t.getTime() / 60000) * 60000) / 3600000; if (isFinite(fark)) return { y: g('year'), m: g('month'), d: g('day'), fark };
  } catch { /* saat dilimi bilinmiyorsa telefonun saati */ }
  return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate(), fark: -t.getTimezoneOffset() / 60 };
}
export function vakitler(yer: Yer, t = new Date(), h: Hesap = {}): Vakit[] {
  const o = yerelGun(yer.tz, t); const { fark } = yerelGun(yer.tz, new Date(Date.UTC(o.y, o.m - 1, o.d, 12) - o.fark * 3600000)); const r = dakikalar(o.y, o.m, o.d, yer.lat, yer.lon, fark, { yontem: yontemi(yer.ulke), ...h });
  return SIRA.map(([k, ad]) => ({ k, ad, at: new Date(Date.UTC(o.y, o.m - 1, o.d) - fark * 3600000 + Math.round(r[k]) * 60000), saat: yaz(r[k]) }));
}
const YARIN = 24 * 3600000;
export const sonraki = (yer: Yer, now = new Date(), h: Hesap = {}): Vakit => vakitler(yer, now, h).find((v) => v.at > now) ?? vakitler(yer, new Date(now.getTime() + YARIN), h)[0];
export const simdiki = (yer: Yer, now = new Date(), h: Hesap = {}): VakitK => [...vakitler(yer, now, h)].reverse().find((v) => v.at <= now)?.k ?? 'isha';
export const kible = (yer: Yer) => kibleAcisi(yer.lat, yer.lon);
export const kalan = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const HA = ['Muharrem', 'Safer', 'Rebîülevvel', 'Rebîülâhir', 'Cemâziyelevvel', 'Cemâziyelâhir', 'Receb', 'Şâban', 'Ramazan', 'Şevval', 'Zilkade', 'Zilhicce'];
export function hicri(d = new Date()): string {
  try { const p = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(d); const g = (t: string) => Number(p.find((x) => x.type === t)?.value.replace(/\D/g, ''));
    const m = HA[g('month') - 1]; return m && g('year') < 1600 ? `${g('day')} ${m} ${g('year')}` : ''; } catch { return ''; }
}
