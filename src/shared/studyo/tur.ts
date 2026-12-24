import type { IconName } from '../icons';

export type KanalAd = 'muzik' | 'mikrofon' | 'uyari' | 'ortam' | 'efekt';
export type KanalAyar = { acik: boolean; ses: number };
/** Bir ses profilinin bütün ayarları. Her yayın türü için ayrı saklanır. */
export type Ayar = { kanal: Record<KanalAd, KanalAyar>;
  /** Otomatik müzik kısma ve konuşurken müziğin yüzdesi. */ kis: boolean; kisSeviye: number;
  /** Akıllı: konuşunca kısılır. Elle: mikrofon açık kaldıkça kısık durur. */ akilli: boolean; hassas: number;
  /** İniş, dönüş ve bekleme süreleri, milisaniye. */ atak: number; birak: number; bekle: number;
  gurultu: boolean; yankiEngel: boolean; kapi: boolean; otoSes: boolean; yanki: number };
export type ProfilAd = 'muzik' | 'sohbet' | 'kuran';
export type Parca = { k: string; ad: string; alt?: string | null; uri: string; ms?: number; trackId?: string };
/** Başka uygulamanın sesi: geliyor, çalan uygulama yok, uygulama sesini paylaşmaya izin vermiyor. */
export type UygDurum = 'kapali' | 'geliyor' | 'bekliyor' | 'izinsiz';
/** Mikserin saniyede yaklaşık 11 kez gönderdiği gerçek ölçüm. ham ve esik: mikrofonun kazançtan önceki düzeyi ve konuşma sayılma sınırı. */
export type Olcu = { m: number; v: number; u: number; o: number; e: number; c: number; anlik: number; konusuyor: boolean; algi: boolean; ham: number; esik: number; caliyor: boolean; konum: number; sure: number; kayit: number; kulaklik: boolean; uyg: UygDurum; odak: boolean; /** Telefonun medya sesi sıfırda. */ telSessiz?: boolean };
export type Durum = {
  hazir: boolean; kanalId: string | null; kanalAd: string; yayin: string | null; yayinBas: number; /** Yayına giriliyor: ilk parçalar hazırlanıyor. */ giriyor: boolean;
  profil: ProfilAd; ayar: Ayar; konus: boolean; mikAcik: boolean; mikHata: string | null; uyari: string | null;
  liste: Parca[]; sira: number; caliyor: boolean; yukleniyor: boolean; tekrar: boolean;
  gonderilen: number; bekleyen: number; koptu: boolean; hata: string | null; gecikme: number | null; /** Ses canlı hattan da gidiyor: dinleyici yaklaşık bir saniye sonra duyar. */ hat: boolean;
  kayitta: boolean; kalite: Kalite; kayitKalite: KayitKalite; kulaklik: boolean; yerel: number; gorsel: string | null; uygulama: boolean; /** Telefon yayını arkada dondurdu ya da kapattı. */ kesildi: 'dondu' | 'telefon' | 'coktu' | null;
};
export type Kalite = 48 | 64 | 96; export type KayitKalite = 128 | 192 | 256;
export const KANALLAR: { ad: KanalAd; t: string; n: IconName; renk: string; o: 'm' | 'v' | 'u' | 'o' | 'e' }[] = [
  { ad: 'muzik', t: 'Müzik', n: 'music-notes', renk: '#3d92ff', o: 'm' }, { ad: 'mikrofon', t: 'Mikrofon', n: 'microphone', renk: '#9d74ff', o: 'v' },
  { ad: 'uyari', t: 'Uyarı', n: 'bell-ringing', renk: '#35d977', o: 'u' }, { ad: 'ortam', t: 'Ortam', n: 'ear', renk: '#ff9d38', o: 'o' }, { ad: 'efekt', t: 'Efekt', n: 'magic-wand', renk: '#e46bff', o: 'e' }];
export const PROFILLER: { ad: ProfilAd; t: string; n: IconName; s: string }[] = [
  { ad: 'muzik', t: 'İlahi', n: 'music-notes', s: 'İlahi çalarken araya girip konuşmak için' }, { ad: 'sohbet', t: 'Sohbet', n: 'microphone', s: 'Konuşmanın önde, müziğin geride olduğu yayın' }, { ad: 'kuran', t: "Kur'an tilaveti", n: 'book-open-text', s: 'Tilavet tam sesle çalar, uyarı ve efekt sesleri kapalıdır' }];
export const EFEKTLER: { ad: string; t: string; n: IconName }[] = [{ ad: 'gecis', t: 'Geçiş', n: 'wind' }, { ad: 'ney', t: 'Ney', n: 'music-note' }, { ad: 'kudum', t: 'Kudüm', n: 'metronome' }, { ad: 'su', t: 'Su sesi', n: 'drop' }, { ad: 'kus', t: 'Kuş sesi', n: 'bird' }];
const temel = { kis: true, kisSeviye: 20, akilli: true, hassas: 50, atak: 150, birak: 1000, bekle: 800, gurultu: true, yankiEngel: true, kapi: true, otoSes: true, yanki: 0 };
const k = (muzik: number, uyari: number, efekt: number): Ayar['kanal'] => ({ muzik: { acik: true, ses: muzik }, mikrofon: { acik: true, ses: 85 }, uyari: { acik: uyari > 0, ses: uyari || 50 }, ortam: { acik: false, ses: 50 }, efekt: { acik: efekt > 0, ses: efekt || 40 } });
/** Hazır profiller. İlahi: %90, konuşurken %20. Sohbet: %80, konuşurken %15. Kur'an tilaveti: %100, konuşunca kısılır; uyarı ve efekt sesleri kapalı gelir. */
export const VARSAYILAN: Record<ProfilAd, Ayar> = { muzik: { ...temel, kanal: k(90, 60, 40) }, sohbet: { ...temel, kisSeviye: 15, kanal: k(80, 60, 40) }, kuran: { ...temel, kanal: k(100, 0, 0) } };
/** Süre ayarlarının sınırları (ms). */
export const SURE = { atak: [50, 800], birak: [200, 4000], bekle: [200, 3000] } as const;
export const sinir = (x: number) => Math.max(0, Math.min(100, Math.round(x)));
/** Kayıtlı ayarı güvenle okur: eksik ya da bozuk alanlar hazır profilden gelir, ortam sesi her zaman kapalı açılır. */
export function ayarOku(ham: unknown, ad: ProfilAd): Ayar {
  const v = VARSAYILAN[ad]; const h = (ham && typeof ham === 'object' ? ham : {}) as Partial<Ayar>; const b = (x: unknown, y: boolean) => (typeof x === 'boolean' ? x : y); const s = (x: unknown, y: number) => (typeof x === 'number' && isFinite(x) ? sinir(x) : y);
  const kanal = Object.fromEntries(KANALLAR.map(({ ad: a }) => { const y = h.kanal?.[a]; return [a, { acik: a === 'ortam' ? false : b(y?.acik, v.kanal[a].acik), ses: s(y?.ses, v.kanal[a].ses) }]; })) as Ayar['kanal'];
  const ms = (a: keyof typeof SURE) => { const x = h[a]; return typeof x === 'number' && isFinite(x) ? Math.max(SURE[a][0], Math.min(SURE[a][1], Math.round(x))) : v[a]; };
  return { kanal, kis: b(h.kis, v.kis), kisSeviye: s(h.kisSeviye, v.kisSeviye), akilli: b(h.akilli, v.akilli), hassas: s(h.hassas, v.hassas), atak: ms('atak'), birak: ms('birak'), bekle: ms('bekle'), gurultu: b(h.gurultu, v.gurultu), yankiEngel: b(h.yankiEngel, v.yankiEngel), kapi: b(h.kapi, v.kapi), otoSes: b(h.otoSes, v.otoSes), yanki: s(h.yanki, v.yanki) };
}
/** Dinleyicinin duyduğu yaklaşık gecikme: canlı hatta bir saniye; eski yolda parça süresi, yükleme ve oynatıcının üç parçalık tamponu. */
export const gecikmeMs = (yukleme: number, dilim: number, hat: boolean) => (hat ? 1000 : dilim * 4 + yukleme);
