import { requireOptionalNativeModule, type NativeModule } from 'expo';
import { yontemi, type VakitK } from './hesap';
import type { Yer } from '../vakit';
export type Mod = 'TAM' | 'KISA' | 'SES' | 'TITRE' | 'SESSIZ' | 'KAPALI';
export type EzanAyar = { asr: 'STANDARD' | 'HANAFI'; duzeltme: Partial<Record<VakitK, number>>; vakitler: Record<VakitK, { mod: Mod; once: number }>; ozelSes: string | null; ozelAd: string | null };
const V = (mod: Mod) => ({ mod, once: 0 });
export const EZAN_ILK: EzanAyar = { asr: 'STANDARD', duzeltme: {}, vakitler: { fajr: V('KAPALI'), sunrise: V('KAPALI'), dhuhr: V('KAPALI'), asr: V('KAPALI'), maghrib: V('KAPALI'), isha: V('KAPALI') }, ozelSes: null, ozelAd: null };
export type Durum = { destek: boolean; kesin: boolean; bildirim: boolean; pil: boolean; xiaomi: boolean; ses: number; pusula: boolean; plan: string };
type Olay = { onPusula: (e: { yon: number; dogruluk: number; duz: boolean }) => void };
declare class Yerel extends NativeModule<Olay> { kur(a: string): Promise<void>; durum(): Promise<Durum>; dene(sn: number): Promise<void>; cal(kisa: boolean, ozel: string | null): Promise<void>; sus(): Promise<void>; widgetEkle(buyuk: boolean): Promise<boolean>; ayarAc(t: 'bildirim' | 'kesin' | 'pil' | 'otomatik' | 'ses' | 'uygulama'): Promise<boolean>; pusulaBasla(lat: number, lon: number): void; pusulaDur(): void }
/** modules/nur-ezan: alarm, ezan sesi, pusula ve ana ekran widget'ı (yalnızca Android). */
export const yerel = requireOptionalNativeModule<Yerel>('NurEzan');
export const ezanAcik = (e: EzanAyar) => Object.values(e.vakitler).some((v) => v.mod === 'TAM' || v.mod === 'KISA');
export const ezanKur = async (yer: Yer, e: EzanAyar) => { await yerel?.kur(JSON.stringify({ yer: { ad: yer.ad, lat: yer.lat, lon: yer.lon, tz: yer.tz }, yontem: yontemi(yer.ulke), asr: e.asr, duzeltme: e.duzeltme, vakitler: e.vakitler, ozelSes: e.ozelSes ?? '' })); };
