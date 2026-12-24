import AsyncStorage from '@react-native-async-storage/async-storage';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { AppState, Platform } from 'react-native';
import { db, Mesaj, rpc } from '../api';
import { canliAyar, kilit, radio, refresh, serverNow, tekSes } from '../radio';
import { ayarOku, gecikmeMs, KANALLAR, type Ayar, type Durum, type KanalAd, type Kalite, type KayitKalite, type Olcu, type Parca, type ProfilAd, sinir, SURE, VARSAYILAN } from './tur';
import { bildirimIzni, dilimOku, dilimSil as sil, M, mikIzni as izin } from './yerli';

// Konsolun beyni. Telefonda da tarayıcıda da aynıdır: ses mikserini (yerli.ts, yerli.web.ts) yönetir, dört saniyelik yayın parçalarını sunucuya taşır, kopunca güvenli duruma geçer.
export const destek = !!M; const web = Platform.OS === 'web';
const BOS: Olcu = { m: 0, v: 0, u: 0, o: 0, e: 0, c: 0, anlik: 90, konusuyor: false, algi: false, ham: 0, esik: 0, caliyor: false, konum: 0, sure: 0, kayit: 0, kulaklik: false, uyg: 'kapali', odak: true };
let d: Durum = { hazir: false, kanalId: null, kanalAd: '', yayin: null, yayinBas: 0, giriyor: false, profil: 'muzik', ayar: VARSAYILAN.muzik, konus: false, mikAcik: false, mikHata: null, uyari: null, liste: [], sira: -1, caliyor: false, yukleniyor: false, tekrar: true,
  gonderilen: 0, bekleyen: 0, koptu: false, hata: null, gecikme: null, hat: false, kayitta: false, kalite: 64, kayitKalite: 192, kulaklik: false, yerel: 80, gorsel: null, uygulama: false, kesildi: null };
let olcu = BOS; const ds = new Set<() => void>(), os = new Set<(o: Olcu) => void>();
const set = (p: Partial<Durum>) => { d = { ...d, ...p }; ds.forEach((f) => f()); };
export const durum = () => d; export const dinleDurum = (f: () => void) => { ds.add(f); return () => { ds.delete(f); }; };
/** Ses göstergeleri: saniyede yaklaşık 11 kez, gerçek ses verisiyle. */
export const dinleOlcu = (f: (o: Olcu) => void) => { os.add(f); f(olcu); return () => { os.delete(f); }; };
export const sonOlcu = () => olcu;
/** Yayın sahnesi (Sahne.tsx): başka cihazdaki konsolun görünen hâlini bu sayfanın göstergelerine koyar, ses motoruna dokunmaz. */
export const sahneye = (p: Partial<Durum> | null, o?: Partial<Olcu>) => { if (p) set(p); if (o) { olcu = { ...olcu, ...o }; os.forEach((f) => f(olcu)); } };

// ---- Ayarlar ve profiller --------------------------------------------------
let kayitli: Partial<Record<ProfilAd, Ayar>> = {}, yaz: ReturnType<typeof setTimeout> | undefined, okundu: Promise<void> | null = null;
const PROFIL = ['muzik', 'sohbet', 'kuran'] as const; const jo = (x: string | null) => { try { return x ? JSON.parse(x) : null; } catch { return null; } };
/** 1.5.0 ile hazır profiller yenilendi: eski anahtardan yalnızca kalite ve ses tercihleri alınır, profil ayarları yeni hâliyle başlar. */
const oku = () => (okundu ??= Promise.all([AsyncStorage.getItem('konsol2'), AsyncStorage.getItem('konsol')]).then(([y, e]) => { const j = jo(y) ?? {}, g = jo(y) ?? jo(e) ?? {}; PROFIL.forEach((a) => { kayitli[a] = ayarOku(j.profil?.[a], a); });
  const profil: ProfilAd = PROFIL.includes(j.son) ? j.son : 'muzik'; set({ profil, ayar: kayitli[profil]!, kalite: [48, 64, 96].includes(g.kalite) ? g.kalite : 64, kayitKalite: [128, 192, 256].includes(g.kayitKalite) ? g.kayitKalite : 192, yerel: typeof g.yerel === 'number' ? sinir(g.yerel) : 80, tekrar: g.tekrar !== false }); }).catch(() => {}));
/** Son kullanılan yayın görseli hatırlanır; ilk açılışta Kâbe görseli hazır gelir. */
const gorselOku = async () => { const g = await AsyncStorage.getItem('konsol-gorsel').catch(() => null); if (d.gorsel || g === '') return; const u = g && !g.startsWith('hazir:') ? (await db.auth.getSession()).data.session?.user.id : null; set({ gorsel: !g || (u !== null && !g.startsWith(u + '/')) ? 'hazir:kabe-aksam' : g }); };
const gorselYaz = (g: string | null) => void AsyncStorage.setItem('konsol-gorsel', g ?? '').catch(() => {});
export const ayarlariYukle = () => { void oku(); void gorselOku().catch(() => {}); };
const diske = () => { clearTimeout(yaz); yaz = undefined; void AsyncStorage.setItem('konsol2', JSON.stringify({ profil: kayitli, son: d.profil, kalite: d.kalite, kayitKalite: d.kayitKalite, yerel: d.yerel, tekrar: d.tekrar })).catch(() => {}); };
const sakla = () => { kayitli[d.profil] = d.ayar; clearTimeout(yaz); yaz = setTimeout(diske, 400); };
const kisAyari = (a: Ayar) => { M!.kisma(a.kis, a.kisSeviye); M!.algilama(a.akilli, a.hassas, a.atak, a.birak, a.bekle); M!.mikrofonAyari(a.gurultu, a.yankiEngel, a.kapi, a.otoSes, a.yanki); };
function uygula(a: Ayar) { if (!M || !d.hazir) return; for (const { ad } of KANALLAR) M.kanal(ad, a.kanal[ad].acik, a.kanal[ad].ses); kisAyari(a); M.yerelSes(d.yerel); }
export function kanalAyar(ad: KanalAd, p: { acik?: boolean; ses?: number }) { const y = { ...d.ayar.kanal[ad], ...p }; y.ses = sinir(y.ses); set({ ayar: { ...d.ayar, kanal: { ...d.ayar.kanal, [ad]: y } } }); if (d.hazir) M?.kanal(ad, y.acik, y.ses); sakla(); }
/** Kaydırıcı sürüklenirken sesi anında değiştirir; ayar parmak kalkınca saklanır. */
export const sesCanli = (ad: KanalAd, ses: number) => { if (d.hazir) M?.kanal(ad, d.ayar.kanal[ad].acik, ses); };
export function ayarla(p: Partial<Omit<Ayar, 'kanal'>>) { const a = { ...d.ayar, ...p }; for (const x of ['atak', 'birak', 'bekle'] as const) a[x] = Math.max(SURE[x][0], Math.min(SURE[x][1], Math.round(a[x]))); set({ ayar: a }); if (d.hazir && M) kisAyari(a); sakla(); }
/** Kısma kaydırıcısı sürüklenirken: konuşma sürüyorsa müzik parmakla birlikte iner çıkar. */
export const kisCanli = (seviye: number) => { if (d.hazir) M?.kisma(d.ayar.kis, seviye); };
export const hassasCanli = (h: number) => { if (d.hazir) M?.algilama(d.ayar.akilli, h, d.ayar.atak, d.ayar.birak, d.ayar.bekle); };
/** Profil değişince ayarlar o yayın türü için kayıtlı hâline döner. Ortam sesi hiçbir profille kendiliğinden açılmaz. */
export function profilSec(ad: ProfilAd) { if (ad === d.profil) return; kayitli[d.profil] = d.ayar; const a = ayarOku(kayitli[ad], ad); set({ profil: ad, ayar: a }); uygula(a); sakla(); }
export const profilAyari = (ad: ProfilAd) => (ad === d.profil ? d.ayar : ayarOku(kayitli[ad], ad));
export function profilSifirla() { const a = ayarOku(null, d.profil); set({ ayar: a }); uygula(a); sakla(); }
export function yerelSes(x: number) { set({ yerel: sinir(x) }); if (d.hazir) M?.yerelSes(d.yerel); sakla(); }
export async function kaliteSec(k: Kalite) { set({ kalite: k }); sakla(); if (d.yayin && M) { disc++; await M.yayinBasla(k * 1000, canliAyar.dilim); } }
export const kayitKaliteSec = (k: KayitKalite) => { set({ kayitKalite: k }); sakla(); };

// ---- Motoru aç, kapat ------------------------------------------------------
let aboneler: { remove(): void }[] = [], acilis: Promise<void> | null = null, devam: { k: string; ms: number; calsin: boolean } | null = null, odakSoylendi = false, telSoylendi = false, konusAni = 0;
export const hazirla = (kanalId: string, kanalAd: string): Promise<void> => (acilis ??= hazirlaIc(kanalId, kanalAd).finally(() => { acilis = null; }));
async function hazirlaIc(kanalId: string, kanalAd: string) {
  if (!M) throw new Mesaj('Yayın stüdyosu bu cihazda çalışmıyor.');
  await oku(); if (!d.hazir) await gorselOku().catch(() => {}); if (d.hazir && d.kanalId === kanalId) return; if (d.hazir) { if (d.yayin || d.giriyor) throw new Mesaj(`Şu an ${d.kanalAd} kanalında yayındasın. Önce o yayını bitir.`); await kapat(); }
  await bildirimIzni(); if (yarim) { tani(yarim); yarim = null; }
  kilit.yayinda = true; kilit.birak = () => { if (d.yayin || d.giriyor || d.kayitta) return false; void kapat(); return true; }; radio.stop(); tekSes.kuranDur(); aboneler.forEach((a) => a.remove()); aboneler = [
    M.addListener('olcu', (e: Olcu & { konus: boolean; acikMik: boolean; kayit: number }) => { olcu = e; os.forEach((f) => f(e)); uyandir();
      if (e.telSessiz && d.yayin && !telSoylendi) { telSoylendi = true; set({ uyari: 'Telefonun medya sesi kapalı. Yayın sürüyor, ama başka uygulamaya geçersen telefon yayını kesebilir. Sesi biraz aç.' }); }
      const konus = Date.now() - konusAni < 900 ? d.konus : e.konus; // düğmeye yeni basıldıysa yoldaki eski ölçüm onu geri almasın
      if (konus !== d.konus || e.acikMik !== d.mikAcik || e.kulaklik !== d.kulaklik || e.caliyor !== d.caliyor) { const degisti = d.konus !== konus; set({ konus, mikAcik: e.acikMik, kulaklik: e.kulaklik, caliyor: e.caliyor }); if (degisti) void bildirDurum({ mik: konus }); } }),
    M.addListener('dilim', (e: { yol: string; ms: number }) => {
      sirada.push({ yol: e.yol, ms: e.ms, disc, at: Date.now() }); const ilk = sirada.findIndex((x) => x.n === undefined); // gönderilmeye başlanan parça atılmaz: numaralar arada boşluk bırakmasın
      if (ilk >= 0 && sirada.reduce((a, x) => a + x.ms, 0) > EN_COK && sirada.length - ilk > 2) { sirada.splice(ilk, sirada.length - ilk - 2).forEach((x) => sil(x.yol)); disc++; sirada.slice(ilk).forEach((x) => { x.disc = disc; }); }
      set({ bekleyen: d.yayin ? sirada.length : 0 }); void pompa(nesil);
      if (d.yayin && canliAyar.hat !== hatAdres) { M!.hatKapat(); set({ hat: false }); void hatBagla(d.yayin); } }), // hattın adresi yayın sürerken açıldı ya da değişti
    M.addListener('parca', (e: { durum: string; kimlik?: string; mesaj?: string }) => parca(e)),
    M.addListener('mikrofon', (e: { acik: boolean; hata?: string }) => { if (e.acik) set({ mikHata: null }); else { set({ konus: false, mikAcik: false, mikHata: e.hata === 'izin verilmedi' ? 'Mikrofon izni verilmedi. Adres çubuğundaki simgeye dokun, mikrofona izin ver, sonra yeniden KONUŞ’a bas.' : `Mikrofon açılamadı (${e.hata ?? 'bilinmiyor'}). Başka bir uygulama kullanıyor olabilir, tekrar dokun.` }); ortamKapandi(); bildirDurum({ mik: false }); } }),
    M.addListener('durum', (e: { neden: string }) => { set({ konus: false, ...(e.neden === 'arama' ? { uyari: 'Telefon görüşmesi başladı, mikrofon kapatıldı. Müzik yayında sürüyor.' } : {}) }); if (e.neden === 'acil') ortamKapandi(); bildirDurum({ mik: false }); }),
    M.addListener('uygulama', (e: { acik: boolean; neden?: string }) => { set({ uygulama: false, ...(e.neden === 'sistem' ? { uyari: web ? 'Paylaşılan sekmenin sesi durdu.' : 'Uygulama sesi durdu: ekran kilitlenince ya da paylaşım kapatılınca Android bu sesi keser.' } : {}) }); void bildirDurum({}); }),
    // Başka uygulama ses çalınca yayındaki müzik durmaz; yalnızca bu telefonda duyulmaz. Bir yayında bir kez söylenir.
    M.addListener('odak', (e: { var: boolean }) => { if (!e.var && d.yayin && !odakSoylendi) { odakSoylendi = true; set({ uyari: 'Telefonda başka bir ses açıldı. Yayındaki müzik sürüyor, yalnızca bu telefonda duyulmuyor.' }); } }),
    // Telefon ya da tarayıcı uygulamayı dondurup çözdüyse bağlantılar ölmüştür: beklemeden yenisiyle sürdürülür
    M.addListener('dondu', (e: { ms: number }) => { const id = d.yayin; if (!id) return; tani('dondu', e.ms); hemen(); hatSay = 0; void hatBagla(id); set({ kesildi: 'dondu', uyari: `${web ? 'Sayfa arkadayken yayın' : 'Telefon, uygulama arkadayken yayını'} ${e.ms > 90000 ? Math.round(e.ms / 60000) + ' dakika' : Math.round(e.ms / 1000) + ' saniye'} ${web ? 'durdu' : 'durdurdu'}.` }); }),
    M.addListener('hat', (e: { durum: 'bagli' | 'koptu' | 'red' | 'baska' }) => { const id = d.yayin; if (!id) return; set({ hat: e.durum === 'bagli' }); if (e.durum === 'bagli') { hatSay = 0; return; } if (e.durum !== 'baska') void bekle(Math.min(12000, 400 * 2 ** Math.min(hatSay++, 5)) * (e.durum === 'red' ? 4 : 1)).then(() => hatBagla(id)); }),
    M.addListener('kumanda', (e: { ne: string }) => (e.ne === 'sonraki' ? ileri() : geri())),
    M.addListener('hata', (e: { nerede: string; mesaj?: string }) => { if (e.nerede === 'kodlayici' && d.yayin && onar < 3) { onar++; disc++; void bekle(1000).then(() => (d.yayin ? M!.yayinBasla(d.kalite * 1000, canliAyar.dilim) : undefined)).catch(() => {}); return; } set({ hata: e.nerede === 'servis' ? 'Yayın servisi açılamadı. Uygulamayı kapatıp yeniden dene.' : `Ses işlenemedi: ${e.mesaj ?? ''}` }); }),
  ];
  await M.basla(kanalAd); await activateKeepAwakeAsync('konsol').catch(() => {});
  set({ hazir: true, kanalId, kanalAd, konus: false, mikAcik: false, mikHata: null, uyari: null, hata: null }); uygula(d.ayar);
  // Mikser arada kapandıysa müzik kaldığı yerden sürer
  const p = d.liste[d.sira]; if (p) { const x = devam?.k === p.k ? devam : null; M.cal(p.uri, p.k, x?.ms ?? 0, !!x?.calsin); M.parcaAdi(p.ad); siradaki(); } devam = null;
}
const ortamKapandi = () => { if (d.ayar.kanal.ortam.acik) set({ ayar: { ...d.ayar, kanal: { ...d.ayar.kanal, ortam: { ...d.ayar.kanal.ortam, acik: false } } } }); };
export async function kapat() {
  if (!M || !d.hazir) return; if (d.kayitta) await kayitBitir().catch(() => null); nesil++; const p = d.liste[d.sira]; devam = p ? { k: p.k, ms: olcu.konum, calsin: d.caliyor && !d.uygulama } : null; await M.durdur().catch(() => {}); aboneler.forEach((a) => a.remove()); aboneler = []; sirada.forEach((x) => sil(x.yol)); sirada = []; void Promise.resolve(deactivateKeepAwake('konsol')).catch(() => {}); kilit.yayinda = false; kilit.birak = null; olcu = BOS; os.forEach((f) => f(BOS)); ortamKapandi();
  set({ hazir: false, kanalId: null, yayin: null, giriyor: false, konus: false, mikAcik: false, caliyor: false, yukleniyor: false, bekleyen: 0, koptu: false, gecikme: null, hat: false, kayitta: false, uygulama: false });
}

// Boşta duran mikser (yayın, kayıt, müzik, mikrofon yok) uygulama bir dakika arkada kalırsa kapanır; pil ve bildirim boşuna harcanmaz.
let arka = 0; if (M) AppState.addEventListener('change', (s) => { if (s !== 'active' && yaz) diske(); const n = ++arka; const bos = () => d.hazir && !d.yayin && !d.giriyor && !d.kayitta && !d.caliyor && !d.konus && !d.uygulama; if (s === 'background' && bos()) void bekle(60000).then(() => { if (n === arka && bos()) void kapat(); }); });
// ---- Yayın -----------------------------------------------------------------
const EN_COK = 24000; // bu kadar milisaniyeden fazla geride kalınırsa canlıya dönülür
/** n: sunucudaki sıra numarası, yuk: süren yükleme. */
type Dilim = { yol: string; ms: number; disc: number; at: number; n?: number; yuk?: Promise<void> };
let sirada: Dilim[] = [], nesil = 0, seq = 0, disc = 0, mesgul = -1, kopus = 0, onar = 0;
let bekler: { son: number; f: () => void }[] = []; const uyandir = () => { if (!bekler.length) return; const n = Date.now(); const h = bekler.filter((b) => b.son <= n); bekler = bekler.filter((b) => b.son > n); h.forEach((b) => b.f()); };
const hemen = () => { const h = bekler; bekler = []; h.forEach((b) => b.f()); };
/** Ekran kapalıyken telefonun zamanlayıcıları durur; bekleme, mikserin ölçüm olaylarıyla da uyanır. */
const bekle = (ms: number) => new Promise<void>((r) => { let b = false; const f = () => { if (!b) { b = true; r(); } }; bekler.push({ son: Date.now() + ms, f }); setTimeout(f, ms); });
const sureli = <T,>(p: Promise<T>, ms: number) => Promise.race([p, bekle(ms).then((): T => { throw new Error('fetch: zaman aşımı'); })]);
async function dosyaYolla(id: string, n: number, yol: string) {
  const veri = await dilimOku(yol); const { error } = await sureli(db.storage.from('radio-live').upload(`${id}/${n}.aac`, veri, { contentType: 'audio/aac', cacheControl: '3600', upsert: false }), 12000);
  if (error && !/exist|duplicate/i.test(error.message)) throw error;
}
async function pompa(g: number) {
  if (mesgul === g) return; mesgul = g; // her yayın kuşağının tek göndericisi olur
  try { while (sirada.length && g === nesil && d.yayin) {
    const x = sirada[0], id = d.yayin, t0 = Date.now();
    // Parçalar kısa: geride kalınırsa üçü birden yüklenir, sunucuya bildirme hep sırayla
    for (const y of sirada.slice(0, 3)) if (!y.yuk) { y.n ??= seq++; const p = dosyaYolla(id, y.n, y.yol); y.yuk = p; p.catch(() => { if (y.yuk === p) y.yuk = undefined; }); }
    const n = x.n!;
    try {
      await x.yuk;
      await sureli(rpc('push_segment', { p_stream: id, p_seq: n, p_ms: x.ms, p_disc: x.disc }), 9000);
      if (g !== nesil) return; if (sirada[0] === x) sirada.shift(); sil(x.yol);
      const geri = d.koptu; kopus = 0; set({ gonderilen: d.gonderilen + 1, bekleyen: sirada.length, koptu: false, hata: null, gecikme: gecikmeMs(Date.now() - t0, x.ms, d.hat), ...(geri ? { uyari: 'Bağlantı geri geldi, yayın sürüyor. Ses ayarların aynı.' } : {}) }); if (geri) void bildirDurum({}, true);
      if (n % 15 === 0 && n > 60) void db.storage.from('radio-live').remove(Array.from({ length: 15 }, (_, i) => `${id}/${n - 60 + i}.aac`)).catch(() => {});
    } catch (e) {
      const m = (e as Error)?.message ?? ''; if (g !== nesil) return;
      if (/BASKA_CIHAZ/.test(m)) { set({ uyari: 'Yayını başka cihazına aldın, buradaki ses durdu.' }); void yayinKes(); return; }
      if (/YAYIN_BITTI|YETKI_YOK|HESAP_ENGELLI/.test(m)) { set({ hata: d.kesildi === 'dondu' ? (web ? 'Sayfa arkada durduğu için yayın sona erdi.' : 'Telefon uygulamayı arkada durdurduğu için yayın sona erdi.') : 'Yayın sunucuda sona ermiş.' }); void yayinKes(); return; }
      if (!kopus) kopus = Date.now(); set({ bekleyen: sirada.length });
      if (!d.koptu && Date.now() - kopus > 5000) { const acikti = d.konus; if (d.konus || d.ayar.kanal.ortam.acik) { M?.konus(false); if (d.ayar.kanal.ortam.acik) kanalAyar('ortam', { acik: false }); } set({ koptu: true, uyari: acikti ? 'İnternet koptu. Güvenlik için mikrofon kapatıldı.' : 'İnternet koptu. Bağlanınca yayın kendiliğinden sürer.' }); }
      await bekle(1500);
    }
  } } finally { if (mesgul === g) mesgul = -1; }
}
/** Canlı hat: ses, dosya parçalarından ayrı olarak dinleyicilere anında da gider. Hat yoksa ya da koparsa yayın eski yoldan sürer, kendiliğinden yeniden bağlanılır. */
let hatSay = 0, hatAdres: string | null = null;
async function hatBagla(id: string) { hatAdres = canliAyar.hat; if (!canliAyar.hat || !M || d.yayin !== id) return; const j = (await db.auth.getSession().catch(() => null))?.data.session?.access_token; if (j && d.yayin === id) M.hatAc(`${canliAyar.hat}/y/${id}`, j); }
/**
 * Yayına girer. İlk altı saniyenin sesi önce telefonda hazırlanır, sonra kanal bu yayına geçer:
 * o ana dek dinleyicide kanalın çalan müziği sürer, geçişte uzun bir sessizlik olmaz.
 */
export async function yayinaBasla(baslik: string, mevcut: string | null): Promise<void> {
  if (!M || !d.hazir || !d.kanalId) throw new Mesaj('Önce masayı aç.'); if (d.yayin || d.giriyor) return;
  const kanal = d.kanalId; nesil++; sirada = []; disc = 0; kopus = 0; onar = 0; odakSoylendi = false; telSoylendi = false; set({ giriyor: true, hata: null, uyari: null, kesildi: null, gonderilen: 0, bekleyen: 0, koptu: false });
  try {
    await M.yayinBasla(d.kalite * 1000, canliAyar.dilim); for (let i = 0; i < 80 && sirada.length < 3; i++) await bekle(200); if (!sirada.length) throw new Mesaj('Ses hazırlanamadı. Tekrar dene.');
    const id = mevcut ?? await rpc<string>('stream_start', { p_channel: kanal, p_title: baslik, p_mode: 'mic' });
    const { data, error } = await db.from('radio_streams').select('started_at,gorsel').eq('id', id).single(); if (error) throw error;
    seq = Math.max(seq + 1, Math.floor((serverNow() - Date.parse(data.started_at)) / Math.min(900, canliAyar.dilim * .9)) + 5); // uygulama kapanıp yayın sürdürülürse eski numaralar yeniden kullanılmaz
    const ilk = sirada.slice(0, 3), n0 = seq;
    await Promise.all(ilk.map((x, i) => dosyaYolla(id, n0 + i, x.yol))); await rpc('stream_mode', { p_stream: id, p_mode: 'mic' });
    for (const [i, x] of ilk.entries()) { await sureli(rpc('push_segment', { p_stream: id, p_seq: n0 + i, p_ms: x.ms, p_disc: x.disc }), 9000); sil(x.yol); }
    sirada = sirada.filter((x) => !ilk.includes(x)); seq = n0 + ilk.length;
    set({ yayin: id, giriyor: false, yayinBas: Date.parse(data.started_at), gonderilen: ilk.length, gorsel: d.gorsel ?? data.gorsel }); void pompa(nesil); void hatBagla(id);
    await bildirDurum({}, true); await refresh(); void supur(id).catch(() => {});
  } catch (e) { await M.yayinDurdur().catch(() => {}); nesil++; sirada.forEach((x) => sil(x.yol)); sirada = []; set({ giriyor: false, yayin: null }); throw e; }
}
/** Yalnızca bu telefonun gönderimini durdurur; sunucudaki yayın kaydına dokunmaz. */
export async function yayinKes() { if (!M) return; const y = d.yayin; M.hatKapat(); await M.yayinDurdur().catch(() => {}); for (let i = 0; i < 12 && sirada.length && d.yayin && !d.koptu; i++) await bekle(250); nesil++; sirada.forEach((x) => sil(x.yol)); sirada = []; if (y) set({ yayin: null, bekleyen: 0, koptu: false, gecikme: null, hat: false }); M.konus(false); if (d.ayar.kanal.ortam.acik) kanalAyar('ortam', { acik: false }); if (d.uygulama) await uygulamaKapat(); await refresh(); }
export async function yayiniBitir() { const id = d.yayin; await yayinKes(); if (id) await rpc('stream_end', { p_stream: id }); await refresh(); }
async function supur(kalsin: string) { // bitmiş yayınlardan kalan ses parçaları
  const { data } = await db.storage.from('radio-live').list('', { limit: 50 });
  for (const x of data ?? []) if (x.name !== kalsin) { const { data: s } = await db.from('radio_streams').select('status').eq('id', x.name).maybeSingle(); if (s && s.status !== 'ended') continue; const { data: f } = await db.storage.from('radio-live').list(x.name, { limit: 1000 }); if (f?.length) await db.storage.from('radio-live').remove(f.map((y) => `${x.name}/${y.name}`)); }
}
// Dinleyicinin gördüğü durum: mikrofon, çalan parça, görsel. Değiştikçe tek istekle gider.
let son = '', gonderiyor = false, yeniden = false;
async function bildirDurum(p: { mik?: boolean }, zorla = false) {
  if (!d.yayin) return; if (gonderiyor) { yeniden = true; return; } gonderiyor = true;
  try { do { yeniden = false; const v = { p_mik: p.mik ?? d.konus, p_calan: d.caliyor && d.liste[d.sira] ? d.liste[d.sira].ad.slice(0, 150) : d.uygulama ? 'Canlı müzik' : d.ayar.kanal.ortam.acik ? 'Canlı ortam sesi' : '', p_gorsel: d.gorsel ?? '' }; const k = JSON.stringify(v); if (k === son && !zorla) continue; await rpc('yayin_durum', { p_stream: d.yayin, ...v }); son = k; p = {}; zorla = false; } while (yeniden && d.yayin); }
  catch { son = ''; } finally { gonderiyor = false; }
}
export async function gorselSec(g: string | null) { const o = d.gorsel; set({ gorsel: g }); if (!d.yayin) { gorselYaz(g); return; } try { await rpc('yayin_durum', { p_stream: d.yayin, p_gorsel: g ?? '' }); son = ''; gorselYaz(g); await refresh(); } catch (e) { set({ gorsel: o }); throw e; } }

// ---- Mikrofon --------------------------------------------------------------
export async function konus(ac: boolean) {
  if (!M || !d.hazir) throw new Mesaj('Önce masayı aç.'); if (ac) { await izin(); if (!d.ayar.kanal.mikrofon.acik) kanalAyar('mikrofon', { acik: true }); } konusAni = Date.now(); set({ konus: ac, mikHata: null }); M.konus(ac); void bildirDurum({ mik: ac });
}
/** Çevre sesi yalnızca kullanıcının açık onayından sonra çağrılır. */
export async function ortamAc(ac: boolean) { if (ac) await izin(); kanalAyar('ortam', { acik: ac }); void bildirDurum({}); }
export function acilSessiz() { konusAni = Date.now(); set({ konus: false }); M?.acilSessiz(); ortamKapandi(); void bildirDurum({ mik: false }); }
export const uyariSil = () => set({ uyari: null });

// ---- Başka uygulamanın sesi (Android 10 ve üstü) ---------------------------
/** Telefonda çalan müzik uygulamasının sesini yayına alır; o uygulama kapanmaz, duraklamaz. Yalnızca Android'in ve uygulamanın izin verdiği ses gelir. */
export const uygulamaDestek = () => { try { return !!M?.uygulamaDestek(); } catch { return false; } };
export async function uygulamaAc() {
  if (!M || !d.hazir) throw new Mesaj('Önce masayı aç.'); await izin(); const s = await M.uygulamaAc();
  if (s === 'red' || s === 'vazgeçildi') throw new Mesaj('İzin verilmedi, uygulamanın sesi alınmadı.'); if (s) throw new Mesaj(`Uygulamanın sesi alınamadı (${s}).`);
  set({ uygulama: true, caliyor: false }); if (!d.ayar.kanal.muzik.acik) kanalAyar('muzik', { acik: true }); void bildirDurum({});
}
export async function uygulamaKapat() { set({ uygulama: false }); await M?.uygulamaKapat().catch(() => {}); void bildirDurum({}); }

// ---- Yayın arkada kesilmesin ------------------------------------------------
/** serbest: telefon bu uygulamayı arkada durdurmayacak. xiaomi: bu telefonlarda ayrıca "Kısıtlama yok" seçilmeli. */
export const pil = () => { try { return { serbest: M ? M.pilSerbest() : true, xiaomi: M ? M.xiaomi() : false }; } catch { return { serbest: true, xiaomi: false }; } };
export const pilIste = () => M?.pilIste() ?? Promise.resolve(); export const pilSayfasi = () => M?.pilSayfasi() ?? Promise.resolve();
/** Yayına girmeden önce sorulacak bir pil ayarı kaldı mı? Xiaomi'nin kendi sayfası okunamaz, bir kez açılması yeter sayılır. */
let miBakildi = false; export const pilGerek = () => { const p = pil(); return !p.serbest || (p.xiaomi && !miBakildi); };
export const miAcildi = () => miBakildi; export const miAc = async () => { await pilSayfasi(); miBakildi = true; void AsyncStorage.setItem('pil-xiaomi', '1').catch(() => {}); };
if (!web) void AsyncStorage.getItem('pil-xiaomi').then((x) => { miBakildi = x === '1'; }).catch(() => {});
export const kesildiSil = () => set({ kesildi: null });
/** Telefon yayını yarıda kestiyse nedeni (telefon modeli, süre, pil izni) sunucuya yazılır ki sorun bulunabilsin. Otuz gün sonra silinir. */
function tani(olay: string, ms = 0) { if (web) return; const c = Platform.constants as { Manufacturer?: string; Model?: string }; void rpc('yayin_tani', { p_olay: olay, p_ms: Math.round(ms), p_telefon: `${c.Manufacturer ?? ''} ${c.Model ?? ''}`.trim(), p_android: Number(Platform.Version) || 0, p_pil: pil().serbest }).catch(() => {}); }
let yarim: string | null = null; if (M) try { yarim = M.yarimYayin(); if (yarim === 'telefon' || yarim === 'coktu') d = { ...d, kesildi: yarim }; } catch { /* eski derleme */ }

// ---- Müzik listesi ---------------------------------------------------------
const cal = (i: number, konum = 0) => {
  const p = d.liste[i]; if (!p || !M) return; set({ sira: i, yukleniyor: true }); const f = () => { M!.cal(p.uri, p.k, konum, true); M!.parcaAdi(p.ad); siradaki(); void bildirDurum({}); };
  if (d.uygulama) void uygulamaKapat().then(f); else f(); // iki müzik üst üste binmesin
};
const siradaki = () => { const n = sonraki(); M?.sonraki(n && d.liste.length > 1 ? n.uri : null, n && d.liste.length > 1 ? n.k : null); };
const sonraki = (): Parca | null => d.liste[d.sira + 1] ?? (d.tekrar ? d.liste[0] ?? null : null);
let hataSay = 0, bitmis = false;
function parca(e: { durum: string; kimlik?: string; mesaj?: string }) {
  if (e.durum === 'gecti') { const i = d.liste.findIndex((x) => x.k === e.kimlik); if (i >= 0) { set({ sira: i }); M?.parcaAdi(d.liste[i].ad); } siradaki(); void bildirDurum({}); }
  else if (e.durum === 'caliyor') { hataSay = 0; bitmis = false; set({ caliyor: true, yukleniyor: false }); void bildirDurum({}); }
  else if (e.durum === 'durdu') { set({ caliyor: false }); void bildirDurum({}); } else if (e.durum === 'yukleniyor') set({ yukleniyor: true });
  else if (e.durum === 'bitti') { bitmis = true; set({ caliyor: false, yukleniyor: false }); if (d.tekrar && d.liste.length) cal(d.liste.length === 1 ? 0 : (d.sira + 1) % d.liste.length); else void bildirDurum({}); }
  else if (e.durum === 'hata') { const p = d.liste[d.sira]; set({ caliyor: false, yukleniyor: false, uyari: `${p?.ad ?? 'Parça'} çalınamadı${d.liste.length > 1 ? ', sıradakine geçildi' : ''}.` }); if (d.liste.length > 1 && ++hataSay < d.liste.length) cal((d.sira + 1) % d.liste.length); }
}
export function listeEkle(p: Parca[], nasil: 'simdi' | 'sonra' | 'sona') {
  if (!p.length) return; const bos = d.sira < 0 || !d.liste.length; let l = d.liste, i = d.sira;
  if (nasil === 'simdi') { const kalan = l.filter((x) => !p.some((y) => y.k === x.k)); const yer = bos ? 0 : Math.max(0, kalan.findIndex((x) => x.k === l[i]?.k) + 1); l = [...kalan.slice(0, yer), ...p, ...kalan.slice(yer)]; i = yer; }
  else { const y = p.filter((x) => !l.some((z) => z.k === x.k)); l = nasil === 'sonra' && !bos ? [...l.slice(0, i + 1), ...y, ...l.slice(i + 1)] : [...l, ...y]; }
  set({ liste: l.slice(0, 500) }); if (nasil === 'simdi' || bos) { if (!d.ayar.kanal.muzik.acik) kanalAyar('muzik', { acik: true }); cal(Math.max(0, i)); } else siradaki();
}
export const listeDegis = (p: Parca[], konum = 0) => { set({ liste: p.slice(0, 500), sira: -1 }); if (p.length) { if (!d.ayar.kanal.muzik.acik) kanalAyar('muzik', { acik: true }); cal(0, konum); } };
/** Kanalda çalan müziği kaldığı yerden konsola alır; yayıncının hazırladığı liste arkasında durur. */
export const devral = (p: Parca[], konum: number) => listeDegis([...p, ...d.liste.filter((x) => !p.some((y) => y.k === x.k))], konum);
export function listeCikar(k: string) { const i = d.liste.findIndex((x) => x.k === k); if (i < 0) return; const calan = i === d.sira; set({ liste: d.liste.filter((x) => x.k !== k), sira: i < d.sira ? d.sira - 1 : d.sira }); if (!d.liste.length) { M?.sus(); set({ sira: -1, caliyor: false }); void bildirDurum({}); } else if (calan) cal(d.sira % d.liste.length); else siradaki(); }
export const listeTemizle = () => { M?.sus(); set({ liste: [], sira: -1, caliyor: false, yukleniyor: false }); void bildirDurum({}); };
export const parcaCal = (i: number) => cal(i);
export function oynatDur() {
  if (!d.hazir) return; if (d.uygulama) { if (d.sira >= 0) cal(d.sira, olcu.konum); return; }
  if (d.sira < 0 || bitmis) { if (d.liste.length) cal(Math.max(0, d.sira)); return; } const ac = !d.caliyor; set({ caliyor: ac }); M?.oynat(ac);
}
export const ileri = () => { if (d.liste.length) cal((d.sira + 1) % d.liste.length); };
export const geri = () => { if (!d.liste.length) return; if (olcu.konum > 5000) M?.git(0); else cal((d.sira - 1 + d.liste.length) % d.liste.length); };
export const git = (ms: number) => M?.git(ms);
export const tekrarla = (t: boolean) => { set({ tekrar: t }); siradaki(); sakla(); };
export const efekt = (ad: string) => M?.efekt(ad); export const efektSus = () => M?.efektSus();

// ---- Kayıt -----------------------------------------------------------------
export async function kayitBasla() { if (!M || !d.hazir || d.kayitta) return; await M.kayitBasla(d.kayitKalite * 1000); set({ kayitta: true }); }
export async function kayitBitir(): Promise<string> { if (!M) return ''; set({ kayitta: false }); const yol = await M.kayitDurdur(); if (!yol) throw new Mesaj('Kayıt tamamlanamadı.'); const t = new Date(); const s = (x: number) => String(x).padStart(2, '0'); const yer = await M.kayitSakla(yol, `${d.kanalAd} ${t.getFullYear()}-${s(t.getMonth() + 1)}-${s(t.getDate())} ${s(t.getHours())}.${s(t.getMinutes())}`.replace(/[^\p{L}\p{N} .-]/gu, '')); if (!yer) throw new Mesaj('Kayıt dosyası oluşturulamadı.'); return yer; }
