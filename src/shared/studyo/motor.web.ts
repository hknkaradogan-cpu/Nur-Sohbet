import { Mesaj } from '../api';
import type { Durum, KanalAd, Kalite, KayitKalite, Olcu, Parca, Ayar, ProfilAd } from './tur';
import { VARSAYILAN } from './tur';
// Bilgisayarda ses mikseri henüz yok: konsol açılmaz, sade yayın masası kullanılır.
export const destek = false;
const d: Durum = { hazir: false, kanalId: null, kanalAd: '', yayin: null, yayinBas: 0, profil: 'muzik', ayar: VARSAYILAN.muzik, konus: false, mikAcik: false, mikHata: null, uyari: null, liste: [], sira: -1, caliyor: false, yukleniyor: false, tekrar: true, gonderilen: 0, bekleyen: 0, koptu: false, hata: null, gecikme: null, kayitta: false, kalite: 64, kayitKalite: 192, kulaklik: false, yerel: 80, gorsel: null };
const o: Olcu = { m: 0, v: 0, u: 0, o: 0, e: 0, c: 0, anlik: 75, konusuyor: false, caliyor: false, konum: 0, sure: 0, kayit: 0, kulaklik: false };
export const durum = () => d; export const dinleDurum = (_: () => void) => () => {}; export const dinleOlcu = (_: (o: Olcu) => void) => () => {}; export const sonOlcu = () => o;
const yok = async (): Promise<never> => { throw new Mesaj('Yayın stüdyosu telefondaki uygulamada çalışır.'); };
export const sesCanli = (_a: KanalAd, _s: number) => {}; export const kanalAyar = (_a: KanalAd, _p: { acik?: boolean; ses?: number }) => {}; export const ayarla = (_: Partial<Omit<Ayar, 'kanal'>>) => {}; export const profilSec = (_: ProfilAd) => {}; export const profilSifirla = () => {}; export const yerelSes = (_: number) => {};
export const kaliteSec = async (_: Kalite) => {}; export const kayitKaliteSec = (_: KayitKalite) => {}; export const hazirla = async (_a: string, _b: string): Promise<void> => yok(); export const kapat = async () => {}; export const yayinaBasla = async (_a: string, _b: string | null): Promise<void> => yok(); export const yayinKes = async () => {}; export const yayiniBitir = async () => {};
export const gorselSec = async (_: string | null) => {}; export const konus = async (_: boolean): Promise<void> => yok(); export const ortamAc = async (_: boolean) => {}; export const acilSessiz = () => {}; export const uyariSil = () => {};
export const listeEkle = (_p: Parca[], _n: 'simdi' | 'sonra' | 'sona') => {}; export const listeDegis = (_: Parca[], _k = 0) => {}; export const listeCikar = (_: string) => {}; export const listeTemizle = () => {}; export const parcaCal = (_: number) => {}; export const oynatDur = () => {}; export const ileri = () => {}; export const geri = () => {}; export const git = (_: number) => {}; export const tekrarla = (_: boolean) => {}; export const efekt = (_: string) => {}; export const efektSus = () => {};
export const kayitBasla = async () => {}; export const kayitBitir = async (): Promise<string> => yok();
