/** Namaz takibi, Ramazan, zekât ve cami araması: ekrandan bağımsız hesaplar ("Nur Vakti" uygulamasından taşındı). */
import { uzaklik } from './hesap.ts';
export const BES = ['Sabah', 'Öğle', 'İkindi', 'Akşam', 'Yatsı'];
export const GUN = 86400000;
const iki = (n: number) => String(n).padStart(2, '0');
export const gunKey = (d: Date) => `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
export const gunEkle = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
/** Bir günün kaydı beş bittir: 1 sabah, 2 öğle, 4 ikindi, 8 akşam, 16 yatsı. */
export const say = (m = 0) => { let n = 0; for (let i = 0; i < 5; i++) if (m & (1 << i)) n++; return n; };
/** Bir dönemde kılınan ve beklenen vakit sayısı. Takibe başlamadan önceki günler sayılmaz. */
export function ozet(kil: Record<string, number>, bas: Date, bugun: Date): { n: number; t: number } {
  const son = gunKey(bugun); const ilk = Object.keys(kil).filter((k) => kil[k] && k <= son).sort()[0]; let n = 0, t = 0;
  if (ilk) for (let d = gunEkle(bas, 0), i = 0; gunKey(d) <= son && i < 400; d = gunEkle(d, 1), i++) { const k = gunKey(d); if (k >= ilk) { n += say(kil[k]); t += 5; } }
  return { n, t };
}
export type Ramazan = { bas: number; bayram: number; gun: number; resmi: boolean };
/** Önce Diyanet takvimindeki tarih; takvimde yoksa hicri takvimden tahmin. `gun` Ramazan içindeyken kaçıncı gün olduğudur, değilse 0. */
export function ramazan(liste: readonly (readonly [string, string, boolean])[], bugun: number, hicri: (t: number) => { g: number; a: number } | null): Ramazan | null {
  const t = (ad: string) => liste.filter((x) => x[1] === ad).map((x) => Date.parse(x[0] + 'T00:00:00Z')); const son = t('Ramazan Bayramı 1. Gün'); const kac = (bas: number) => (bugun >= bas ? Math.round((bugun - bas) / GUN) + 1 : 0);
  for (const bas of t('Ramazan Başlangıcı')) { const bayram = son.find((x) => x > bas && x - bas < 32 * GUN); if (bayram && bugun < bayram) return { bas, bayram, gun: kac(bas), resmi: true }; }
  for (let i = -31, bas = 0; i < 400; i++) { const d = bugun + i * GUN, h = hicri(d); if (!h) return null; if (h.a === 9 && h.g === 1) bas = d; if (h.a === 10 && h.g === 1 && bas && d > bugun) return { bas, bayram: d, gun: kac(bas), resmi: false }; }
  return null;
}
/** Din İşleri Yüksek Kurulu'nun esas aldığı nisap: 80,18 gram altın. */
export const NISAP = 80.18;
export type Varlik = { altin: number; gumus: number; nakit: number; ticaret: number; borc: number; gAltin: number; gGumus: number };
export function zekat(v: Varlik) { const toplam = v.altin * v.gAltin + v.gumus * v.gGumus + v.nakit + v.ticaret - v.borc; const nisap = NISAP * v.gAltin; return { toplam, nisap, zekat: nisap > 0 && toplam + 0.005 >= nisap ? toplam * 0.025 : 0 }; }
/** Türkçe yazılan sayı: 1.250,50 ya da 1250.5 */
export function sayi(x: string): number { const s = x.replace(/[^\d.,]/g, ''); const n = parseFloat(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s); return isFinite(n) ? n : 0; }
export type Cami = { ad: string; lat: number; lon: number; km: number };
/** Konum yaklaşık 100 metreye yuvarlanarak gönderilir. */
export const camiSorgu = (lat: number, lon: number, r: number) => `[out:json][timeout:25];nwr["amenity"="place_of_worship"]["religion"="muslim"](around:${r},${lat.toFixed(3)},${lon.toFixed(3)});out center 500;`;
type Oge = { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };
export function camiCoz(j: { elements?: Oge[] }, lat: number, lon: number): Cami[] {
  const l = (j.elements ?? []).flatMap((e) => { const la = e.lat ?? e.center?.lat, lo = e.lon ?? e.center?.lon; return la === undefined || lo === undefined ? [] : [{ ad: e.tags?.['name:tr'] ?? e.tags?.name ?? 'Cami ya da mescit', lat: la, lon: lo, km: uzaklik(lat, lon, la, lo) }]; }).sort((a, b) => a.km - b.km);
  return l.filter((x, i) => !l.slice(0, i).some((y) => y.ad === x.ad && Math.abs(y.km - x.km) < 0.15)).slice(0, 60);
}
