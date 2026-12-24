import type { Yer } from '../vakit';
import { uzaklik } from './hesap';
type Dosya = { s: [string, string, number, number][]; c: [string, string, number, number][] };
export type YerSecenek = { ad: string; bolge: string; lat: number; lon: number };
let tr: Dosya | null = null; const TR = () => (tr ??= require('../../../assets/yer/TR.json') as Dosya);
export const ULKELER = () => require('../../../assets/yer/ulkeler.json') as [string, string, string[]][];
const duz = (d: Dosya): YerSecenek[] => { const ad = new Map(d.s.map((x) => [x[0], x[1]])); return [...d.c.map(([a, k, lat, lon]) => ({ ad: a, bolge: ad.get(k) ?? '', lat, lon })), ...d.s.filter(([k, a]) => !d.c.some((x) => x[1] === k && x[0] === a)).map(([, a, lat, lon]) => ({ ad: a, bolge: '', lat, lon }))]; };
export const iller = () => TR().s.map((x) => x[1]);
export const turkiye = () => duz(TR());
/** Yurt dışı şehirleri uygulamayı büyütmesin diye seçilince iner. */
export async function ulkeYerleri(kod: string): Promise<YerSecenek[]> { const r = await fetch(`https://raw.githubusercontent.com/hknkaradogan-cpu/Nur-Sohbet/main/web-veri/yer/${kod}.json`); if (!r.ok) throw new Error('fetch ' + r.status); return duz((await r.json()) as Dosya); }
/** Birden çok saat dilimi olan ülkede boylama en uygun olanı seçer. */
export function dilim(l: string[], lon: number, fark: (tz: string) => number) { return l.length < 2 ? l[0] : [...l].sort((a, b) => Math.abs(fark(a) - lon / 15) - Math.abs(fark(b) - lon / 15))[0]; }
export function enYakin(lat: number, lon: number): { y: YerSecenek; km: number } { let b = turkiye()[0], k = 1e9; for (const y of turkiye()) { const d = uzaklik(lat, lon, y.lat, y.lon); if (d < k) { k = d; b = y; } } return { y: b, km: k }; }
export const trYer = (y: YerSecenek, gps = false): Yer => ({ ad: y.ad, bolge: y.bolge && y.bolge !== y.ad ? y.bolge : 'Türkiye', lat: y.lat, lon: y.lon, tz: 'Europe/Istanbul', ulke: 'TR', gps });
