/** By-Hkn "Nur Vakti" uygulamasının namaz vakti motoru. Telefonda ezanı kuran PrayerCalc.kt ile aynı sonucu verir; ikisi tests/vakit/ altındaki verilerle doğrulanır. */
export type VakitK = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
type Y = { fajr: number; isha?: number; ishaMin?: number; maghribAngle?: number; tune?: Partial<Record<VakitK, number>> };
export const YONTEM: Record<string, Y> = {
  DIYANET: { fajr: 18, isha: 17, tune: { sunrise: -7, dhuhr: 5, asr: 4.6, maghrib: 8.1, isha: 1.5, fajr: 0 } }, MWL: { fajr: 18, isha: 17 }, ISNA: { fajr: 15, isha: 15 }, EGYPT: { fajr: 19.5, isha: 17.5 }, MAKKAH: { fajr: 18.5, ishaMin: 90 }, KARACHI: { fajr: 18, isha: 18 },
  TEHRAN: { fajr: 17.7, isha: 14, maghribAngle: 4.5 }, JAKIM: { fajr: 20, isha: 18 }, SINGAPORE: { fajr: 20, isha: 18 }, KEMENAG: { fajr: 20, isha: 18 }, KUWAIT: { fajr: 18, isha: 17.5 }, QATAR: { fajr: 18, ishaMin: 90 }, DUBAI: { fajr: 18.2, isha: 18.2 }, GULF: { fajr: 19.5, ishaMin: 90 }, FRANCE: { fajr: 12, isha: 12 }, RUSSIA: { fajr: 16, isha: 15 },
};
const ULKE: [string, string][] = [['TR AZ CY BA MK XK AL BG', 'DIYANET'], ['US CA MX', 'ISNA'], ['SA YE', 'MAKKAH'], ['EG SD LY SY LB IQ JO PS', 'EGYPT'], ['PK IN BD AF', 'KARACHI'], ['IR', 'TEHRAN'], ['MY BN', 'JAKIM'], ['SG', 'SINGAPORE'], ['ID', 'KEMENAG'], ['KW', 'KUWAIT'], ['QA', 'QATAR'], ['AE', 'DUBAI'], ['BH OM', 'GULF'], ['FR', 'FRANCE'], ['RU KZ UZ TJ KG TM', 'RUSSIA']];
export const yontemi = (ulke: string) => ULKE.find(([l]) => l.split(' ').includes(ulke))?.[1] ?? 'MWL';
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const sin = (d: number) => Math.sin(d * D2R), cos = (d: number) => Math.cos(d * D2R), tan = (d: number) => Math.tan(d * D2R);
const fix = (a: number, b: number) => { const r = a - b * Math.floor(a / b); return r < 0 ? r + b : r; };
function julian(y: number, m: number, d: number) { if (m <= 2) { y -= 1; m += 12; } const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4); return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5; }
function gunes(jd: number) {
  const D = jd - 2451545.0; const g = fix(357.529 + 0.98560028 * D, 360), q = fix(280.459 + 0.98564736 * D, 360); const L = fix(q + 1.915 * sin(g) + 0.020 * sin(2 * g), 360); const e = 23.439 - 0.00000036 * D;
  const RA = R2D * Math.atan2(cos(e) * sin(L), cos(L)) / 15; return { decl: R2D * Math.asin(sin(e) * sin(L)), eqt: q / 15 - fix(RA, 24) };
}
export type Opt = { yontem: string; asr?: string; duzeltme?: Partial<Record<VakitK, number>>; yuksek?: string };
/** Gün başından itibaren dakika. tz saat cinsinden (Türkiye 3). */
export function dakikalar(y: number, m: number, d: number, lat: number, lon: number, tz: number, o: Opt): Record<VakitK, number> {
  const M = YONTEM[o.yontem] ?? YONTEM.MWL; const yuksek = o.yuksek ?? 'ANGLE'; const jd = julian(y, m, d) - lon / 360;
  const ogle = (t: number) => fix(12 - gunes(jd + t).eqt, 24);
  const aci = (a: number, t: number, once: boolean) => { const { decl } = gunes(jd + t); const v = (-sin(a) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat)); const T = R2D * Math.acos(Math.max(-1, Math.min(1, v))) / 15; return { t: ogle(t) + (once ? -T : T), yok: v < -1 || v > 1 }; };
  const ikindi = (k: number, t: number) => { const { decl } = gunes(jd + t); return aci(-R2D * Math.atan(1 / (k + tan(Math.abs(lat - decl)))), t, false).t; };
  let t = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, sunset: 18, maghrib: 18, isha: 18 }; let yf = false, yi = false;
  for (let i = 0; i < 2; i++) {
    const f = aci(M.fajr, t.fajr / 24, true), sr = aci(0.833, t.sunrise / 24, true), ss = aci(0.833, t.sunset / 24, false); const mg = M.maghribAngle ? aci(M.maghribAngle, t.maghrib / 24, false) : ss; const is = M.isha ? aci(M.isha, t.isha / 24, false) : { t: NaN, yok: false };
    t = { fajr: f.t, sunrise: sr.t, dhuhr: ogle(t.dhuhr / 24), asr: ikindi(o.asr === 'HANAFI' ? 2 : 1, t.asr / 24), sunset: ss.t, maghrib: mg.t, isha: is.t }; yf = f.yok; yi = is.yok;
  }
  for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] += tz - lon / 15;
  if (M.ishaMin) t.isha = t.maghrib + M.ishaMin / 60;
  if (yuksek !== 'NONE') {
    const gece = fix(t.sunrise - t.sunset, 24); const pay = (a: number) => (yuksek === 'MIDDLE' ? 0.5 : yuksek === 'SEVENTH' ? 1 / 7 : a / 60); const fp = pay(M.fajr) * gece;
    if (yf || isNaN(t.fajr) || fix(t.sunrise - t.fajr, 24) > fp) t.fajr = t.sunrise - fp;
    if (!M.ishaMin) { const ip = pay(M.isha!) * gece; if (yi || isNaN(t.isha) || fix(t.isha - t.sunset, 24) > ip) t.isha = t.sunset + ip; }
  }
  const s = (k: VakitK) => t[k] * 60 + (M.tune?.[k] ?? 0) + (o.duzeltme?.[k] ?? 0);
  return { fajr: s('fajr'), sunrise: s('sunrise'), dhuhr: s('dhuhr'), asr: s('asr'), maghrib: s('maghrib'), isha: s('isha') };
}
export const yaz = (dk: number) => { if (!isFinite(dk)) return '--:--'; const m = ((Math.round(dk) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const KABE = { lat: 21.4224779, lon: 39.8262136 };
export const kibleAcisi = (lat: number, lon: number) => { const dL = (KABE.lon - lon) * D2R, a = lat * D2R, b = KABE.lat * D2R; return (Math.atan2(Math.sin(dL), Math.cos(a) * Math.tan(b) - Math.sin(a) * Math.cos(dL)) * R2D + 360) % 360; };
export const uzaklik = (a: number, b: number, c = KABE.lat, d = KABE.lon) => { const p = (c - a) * D2R, l = (d - b) * D2R; const x = Math.sin(p / 2) ** 2 + Math.cos(a * D2R) * Math.cos(c * D2R) * Math.sin(l / 2) ** 2; return 2 * 6371.0088 * Math.asin(Math.sqrt(x)); };
