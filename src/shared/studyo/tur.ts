import type { IconName } from '../icons';

export type KanalAd = 'muzik' | 'mikrofon' | 'uyari' | 'ortam' | 'efekt';
export type KanalAyar = { acik: boolean; ses: number };
/** Bir ses profilinin bütün ayarları. Her yayın türü için ayrı saklanır. */
export type Ayar = { kanal: Record<KanalAd, KanalAyar>; kis: boolean; kisSeviye: number; gurultu: boolean; yankiEngel: boolean; kapi: boolean; otoSes: boolean; yanki: number };
export type ProfilAd = 'muzik' | 'sohbet' | 'kuran';
export type Parca = { k: string; ad: string; alt?: string | null; uri: string; ms?: number; trackId?: string };
export type Olcu = { m: number; v: number; u: number; o: number; e: number; c: number; anlik: number; konusuyor: boolean; caliyor: boolean; konum: number; sure: number; kayit: number; kulaklik: boolean };
export type Durum = {
  hazir: boolean; kanalId: string | null; kanalAd: string; yayin: string | null; yayinBas: number;
  profil: ProfilAd; ayar: Ayar; konus: boolean; mikAcik: boolean; mikHata: string | null; uyari: string | null;
  liste: Parca[]; sira: number; caliyor: boolean; yukleniyor: boolean; tekrar: boolean;
  gonderilen: number; bekleyen: number; koptu: boolean; hata: string | null; gecikme: number | null;
  kayitta: boolean; kalite: Kalite; kayitKalite: KayitKalite; kulaklik: boolean; yerel: number; gorsel: string | null;
};
export type Kalite = 48 | 64 | 96; export type KayitKalite = 128 | 192 | 256;
export const KANALLAR: { ad: KanalAd; t: string; n: IconName; renk: string; o: 'm' | 'v' | 'u' | 'o' | 'e' }[] = [
  { ad: 'muzik', t: 'Müzik', n: 'music-notes', renk: '#3d92ff', o: 'm' }, { ad: 'mikrofon', t: 'Mikrofon', n: 'microphone', renk: '#9d74ff', o: 'v' },
  { ad: 'uyari', t: 'Uyarı', n: 'bell-ringing', renk: '#35d977', o: 'u' }, { ad: 'ortam', t: 'Ortam', n: 'ear', renk: '#ff9d38', o: 'o' }, { ad: 'efekt', t: 'Efekt', n: 'magic-wand', renk: '#e46bff', o: 'e' }];
export const PROFILLER: { ad: ProfilAd; t: string }[] = [{ ad: 'muzik', t: 'Müzik' }, { ad: 'sohbet', t: 'Sohbet' }, { ad: 'kuran', t: "Kur'an" }];
export const EFEKTLER: { ad: string; t: string; n: IconName }[] = [{ ad: 'gecis', t: 'Geçiş', n: 'wind' }, { ad: 'ney', t: 'Ney', n: 'music-note' }, { ad: 'kudum', t: 'Kudüm', n: 'metronome' }, { ad: 'su', t: 'Su sesi', n: 'drop' }, { ad: 'kus', t: 'Kuş sesi', n: 'bird' }];
const temel = { kis: true, kisSeviye: 20, gurultu: true, yankiEngel: true, kapi: true, otoSes: true, yanki: 0 };
const k = (muzik: number, mikrofon: number, uyari: number, efekt: number): Ayar['kanal'] => ({ muzik: { acik: muzik > 0, ses: muzik || 60 }, mikrofon: { acik: true, ses: mikrofon }, uyari: { acik: uyari > 0, ses: uyari || 50 }, ortam: { acik: false, ses: 50 }, efekt: { acik: efekt > 0, ses: efekt || 40 } });
/** Hazır profiller. Kur'an tilavetinde müzik, uyarı ve efekt kapalı gelir; hafif cami yankısı açıktır. */
export const VARSAYILAN: Record<ProfilAd, Ayar> = { muzik: { ...temel, kanal: k(75, 80, 60, 40) }, sohbet: { ...temel, kanal: k(40, 85, 60, 40) }, kuran: { ...temel, kis: false, kapi: false, yanki: 18, kanal: k(0, 90, 0, 0) } };
export const sinir = (x: number) => Math.max(0, Math.min(100, Math.round(x)));
/** Kayıtlı ayarı güvenle okur: eksik ya da bozuk alanlar hazır profilden gelir, ortam sesi her zaman kapalı açılır. */
export function ayarOku(ham: unknown, ad: ProfilAd): Ayar {
  const v = VARSAYILAN[ad]; const h = (ham && typeof ham === 'object' ? ham : {}) as Partial<Ayar>; const b = (x: unknown, y: boolean) => (typeof x === 'boolean' ? x : y); const s = (x: unknown, y: number) => (typeof x === 'number' && isFinite(x) ? sinir(x) : y);
  const kanal = Object.fromEntries(KANALLAR.map(({ ad: a }) => { const y = h.kanal?.[a]; return [a, { acik: a === 'ortam' ? false : b(y?.acik, v.kanal[a].acik), ses: s(y?.ses, v.kanal[a].ses) }]; })) as Ayar['kanal'];
  return { kanal, kis: b(h.kis, v.kis), kisSeviye: s(h.kisSeviye, v.kisSeviye), gurultu: b(h.gurultu, v.gurultu), yankiEngel: b(h.yankiEngel, v.yankiEngel), kapi: b(h.kapi, v.kapi), otoSes: b(h.otoSes, v.otoSes), yanki: s(h.yanki, v.yanki) };
}
/** Dinleyicinin duyduğu gecikme: parça süresi + yükleme + oynatıcının tamponu. */
export const gecikmeMs = (yukleme: number) => 4000 + yukleme + 8000;
