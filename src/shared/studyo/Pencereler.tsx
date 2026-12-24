import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as IntentLauncher from 'expo-intent-launcher';
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db, hata, q, rpc } from '../api';
import { useAuth } from '../auth';
import { Avatar } from '../avatar';
import { KIND, type Msg } from '../chat';
import { fileUrl } from '../config';
import { trackTitle } from '../queue';
import { useLoad } from '../useLoad';
import { ago, Between, Btn, c, Empty, Field, H, Icon, IconBtn, Loading, mmss, Mut, Pill, Row, Sheet, T, Toggle, useToast } from '../ui';
import type { Track } from '../yayin/Arsiv';
import { GORSEL_KAT, GORSELLER, gorselKaynak, Resim } from './gorseller';
import * as M from './motor';
import { Cizgi, Surgu, useDurum, useOlcu } from './parcalar';
import { EFEKTLER, type Kalite, type KayitKalite, type Parca, PROFILLER } from './tur';

// ---- Parça yardımcıları ----------------------------------------------------
export const parcadan = (t: Pick<Track, 'id' | 'title' | 'artist' | 'path' | 'duration_ms'>): Parca => ({ k: t.id, trackId: t.id, ad: t.title, alt: t.artist, uri: fileUrl('radio-library', t.path), ms: t.duration_ms });
export async function parcalar(ids: string[]): Promise<Parca[]> { const l: Track[] = []; for (let i = 0; i < ids.length; i += 100) l.push(...await q<Track[]>(db.from('radio_tracks').select('*').in('id', ids.slice(i, i + 100)))); return ids.map((x) => l.find((t) => t.id === x)).filter((t): t is Track => !!t).map(parcadan); }
const SES = /\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i; const kim = (u: string) => 'tel:' + u;
async function dosyaSec(): Promise<Parca[]> { const r = await DocumentPicker.getDocumentAsync({ type: 'audio/*', multiple: true, copyToCacheDirectory: false }); return r.canceled ? [] : r.assets.map((a) => ({ k: kim(a.uri), ad: trackTitle(a.name), alt: 'Telefonumdan', uri: a.uri })); }
async function klasorSec(): Promise<Parca[] | null> {
  const dir = await Directory.pickDirectoryAsync().catch(() => null); if (!dir) return null; const o: { uri: string; name: string }[] = [];
  const gez = (d: Directory, der: number) => { for (const x of d.list()) { if (o.length >= 300) return; if (x instanceof Directory) { if (der < 3) gez(x, der + 1); } else { const ad = decodeURIComponent(x.name).split('/').pop()!; if (SES.test(ad)) o.push({ uri: x.uri, name: ad }); } } };
  gez(dir, 0); return o.sort((a, b) => a.name.localeCompare(b.name, 'tr', { numeric: true })).map((x) => ({ k: kim(x.uri), ad: trackTitle(x.name), alt: 'Telefonumdan', uri: x.uri }));
}
// ---- Favoriler: yalnızca bu telefonda durur --------------------------------
let fav: Parca[] = [], favOk = false; const fs = new Set<() => void>(); const favYaz = (l: Parca[]) => { fav = l; fs.forEach((f) => f()); void AsyncStorage.setItem('konsol-favori', JSON.stringify(l)).catch(() => {}); };
const favOku = () => { if (favOk) return; favOk = true; void AsyncStorage.getItem('konsol-favori').then((x) => { if (x) { fav = JSON.parse(x); fs.forEach((f) => f()); } }).catch(() => {}); };
export const useFavori = () => { useEffect(favOku, []); return useSyncExternalStore((f) => { fs.add(f); return () => { fs.delete(f); }; }, () => fav, () => fav); };
async function favDegis(p: Parca) {
  const v = fav.find((x) => x.k === p.k); if (v) { if (v.uri.includes('/favori-')) try { new File(v.uri).delete(); } catch { /* zaten yok */ } favYaz(fav.filter((x) => x.k !== p.k)); return; }
  let y = p; if (p.uri.startsWith('content://')) { const f = new File(Paths.document, `favori-${Date.now()}.ses`); await new File(p.uri).copy(f); y = { ...p, uri: f.uri }; } // telefon dosyası taşınsa da favori çalsın
  favYaz([y, ...fav].slice(0, 200));
}
const Yildiz = ({ p }: { p: Parca }) => { const l = useFavori(); const v = l.some((x) => x.k === p.k); const toast = useToast(); return <IconBtn n="star" s={20} k={v ? c.gold : '#44557f'} label={v ? `${p.ad}, favorilerden çıkar` : `${p.ad}, favorilere ekle`} onPress={() => void favDegis(p).catch((e) => toast(hata(e), true))} />; };

type P = { open: boolean; onClose: () => void };
type Ekle = (p: Parca[], nasil: 'simdi' | 'sonra' | 'sona') => Promise<void>;
/** Telefondaki ilahiler yüklenmeden, doğrudan miksere girer. */
export function TelefonSheet({ open, onClose, ekle }: P & { ekle: Ekle }) {
  const toast = useToast(); const al = async (f: () => Promise<Parca[] | null>) => { const l = await f(); if (!l) return; if (!l.length) return toast('Burada ses dosyası bulunamadı.', true); await ekle(l, 'simdi'); onClose(); toast(l.length === 1 ? `${l[0].ad} çalıyor.` : `${l.length} parça listeye eklendi.`); };
  return <Sheet open={open} onClose={onClose} title="Telefonumdan çal"><Btn icon="music-notes" title="Dosyaları seç" onPress={() => al(async () => { const l = await dosyaSec(); return l.length ? l : null; })} />{Platform.OS === 'web' ? null : <Btn icon="folder" kind="line" title="Bütün klasörü seç" onPress={() => al(klasorSec)} />}<Mut>Dosyalar yüklenmez, sesleri doğrudan yayına karışır. MP3, M4A, AAC, OGG, WAV ve FLAC olur.</Mut></Sheet>;
}
export function FavoriSheet({ open, onClose, ekle }: P & { ekle: Ekle }) {
  const l = useFavori(); return <Sheet open={open} onClose={onClose} title="Favorilerim">{l.length ? <>{l.length > 1 ? <Btn icon="play" title={`Hepsini çal (${l.length})`} onPress={async () => { await ekle(l, 'simdi'); onClose(); }} /> : null}{l.map((p) => <Satir key={p.k} p={p} ekle={ekle} />)}</> : <Empty icon="star" title="Favorin yok" sub="Çalma listesinde parçanın yanındaki yıldıza dokun." />}</Sheet>;
}
const Satir = ({ p, ekle }: { p: Parca; ekle: Ekle }) => { const toast = useToast(); return <Between style={{ borderBottomWidth: 1, borderColor: '#22325c', paddingBottom: 6, gap: 6 }}><Yildiz p={p} /><View style={{ flex: 1 }}><T w={600} numberOfLines={1}>{p.ad}</T>{p.alt ? <Mut numberOfLines={1}>{p.alt}</Mut> : null}</View><Btn small icon="play" title="Çal" onPress={async () => { await ekle([p], 'simdi'); }} /><IconBtn n="list-plus" label={`${p.ad}, sıraya ekle`} onPress={() => { void ekle([p], 'sona').then(() => toast('Sıraya eklendi.')); }} /></Between>; };

/** Çalma listesi: sıradakiler, ilerleme, tekrar. */
export function ListeSheet({ open, onClose, birak }: P & { birak: (ids: string[], tekrar: boolean) => Promise<void> }) {
  const d = useDurum(); const p = d.liste[d.sira]; const sunucu = d.liste.length > 0 && d.liste.every((x) => x.trackId);
  return <Sheet open={open} onClose={onClose} title="Çalma listesi">{!d.liste.length ? <Empty icon="queue" title="Liste boş" sub="Ses kaynağından ilahi ya da sure seç." /> : <>
    {p ? <View style={{ gap: 8 }}><T w={700} s={17}>{p.ad}</T>{p.alt ? <Mut>{p.alt}</Mut> : null}<Ilerleme /><Oynatici s={30} /></View> : null}
    <Toggle title="Bitince baştan çal" value={d.tekrar} onChange={M.tekrarla} />
    {sunucu ? <Btn small kind="line" icon="moon" title="Telefon kapalıyken de çalsın" onPress={() => birak(d.liste.map((x) => x.trackId!), d.tekrar)} /> : null}
    <Between><H s={16}>Sıradakiler</H><Btn small kind="text" title="Listeyi temizle" onPress={M.listeTemizle} /></Between>
    {d.liste.slice(0, 200).map((x, i) => <Row key={x.k} gap={4} style={{ minHeight: 48, backgroundColor: i === d.sira ? '#1d2f5a' : 'transparent', borderRadius: 10, paddingLeft: 4 }}><Yildiz p={x} /><Pressable accessibilityRole="button" accessibilityLabel={`${x.ad} çal`} onPress={() => M.parcaCal(i)} style={{ flex: 1, paddingVertical: 6 }}><T w={i === d.sira ? 700 : 500} numberOfLines={1}>{x.ad}</T></Pressable>{x.ms ? <Mut>{mmss(x.ms)}</Mut> : null}<IconBtn n="x" s={16} k={c.mut} label={`${x.ad}, listeden çıkar`} onPress={() => M.listeCikar(x.k)} /></Row>)}</>}</Sheet>;
}
export function Ilerleme() { const kn = useOlcu((o) => Math.floor(o.konum / 1000)); const sr = useOlcu((o) => Math.floor(o.sure / 1000)); const [g, setG] = useState(1);
  return <View style={{ gap: 3 }}><Pressable accessibilityLabel="Parçada ilerle" onLayout={(e) => setG(e.nativeEvent.layout.width)} onPress={(e) => sr && M.git((e.nativeEvent.locationX / g) * sr * 1000)} style={{ height: 24, justifyContent: 'center' }}><View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: '#26365c' }}><View style={{ height: 6, borderRadius: 3, backgroundColor: c.gold, width: `${sr ? Math.min(100, (kn / sr) * 100) : 0}%` }} /></View></Pressable><Between><Mut s={12}>{mmss(kn * 1000)}</Mut><Mut s={12}>{sr ? mmss(sr * 1000) : ''}</Mut></Between></View>; }
export function Oynatici({ s = 22 }: { s?: number }) { const d = useDurum(); return <Row gap={2} style={{ justifyContent: 'center' }}><IconBtn n="skip-back" s={s * 0.8} label="Önceki parça" disabled={!d.liste.length} onPress={M.geri} /><IconBtn n={d.caliyor ? 'pause' : 'play'} s={s} label={d.caliyor ? 'Müziği duraklat' : 'Müziği çal'} disabled={!d.liste.length} onPress={M.oynatDur} /><IconBtn n="skip-forward" s={s * 0.8} label="Sonraki parça" disabled={!d.liste.length} onPress={M.ileri} /></Row>; }

// ---- Görsel galerisi -------------------------------------------------------
export function GorselSheet({ open, onClose, canli }: P & { canli: boolean }) {
  const d = useDurum(); const toast = useToast(); const uid = useAuth().session?.user.id; const [kat, setKat] = useState<string>(GORSEL_KAT[0]); const [sec, setSec] = useState<string | null>(null); const { width } = useWindowDimensions(); useEffect(() => { if (open) setSec(d.gorsel); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const kendi = useLoad(async () => (open && uid ? ((await db.storage.from('yayin-gorsel').list(uid, { limit: 40, sortBy: { column: 'created_at', order: 'desc' } })).data ?? []).map((x) => `${uid}/${x.name}`) : []), [open, uid]);
  const liste = kat === 'Benim' ? (kendi.data ?? []).map((x) => ({ v: x, ad: 'Kendi fotoğrafım' })) : GORSELLER.filter((x) => x.kat === kat).map((x) => ({ v: 'hazir:' + x.id, ad: x.ad })); const en = Math.floor((Math.min(width, 760) - 36 - 10) / 2);
  const yukle = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 }); if (r.canceled) return; const a = r.assets[0];
    const im = ImageManipulator.manipulate(a.uri); if (Math.max(a.width, a.height) > 1280) im.resize(a.width >= a.height ? { width: 1280 } : { height: 1280 }); const f = await (await im.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.72 });
    const yol = `${uid}/foto-${Date.now()}.jpg`; const body = await fetch(f.uri).then((x) => x.arrayBuffer()); const { error } = await db.storage.from('yayin-gorsel').upload(yol, body, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) throw error; await kendi.reload(); setKat('Benim'); setSec(yol);
  };
  const goster = async (g: string | null) => { await M.gorselSec(g); toast(g ? (canli ? 'Görsel dinleyenlerin ekranında.' : 'Görsel hazır, yayın başlayınca görünecek.') : 'Görsel kaldırıldı.'); onClose(); };
  return <Sheet open={open} onClose={onClose} title="Görsel galerisi"><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}>{[...GORSEL_KAT, 'Benim'].map((k) => <Pill key={k} title={k} on={k === kat} onPress={() => setKat(k)} />)}</ScrollView>
    {kat === 'Benim' && !liste.length ? <Mut>Telefonundan seçtiğin fotoğraflar burada durur.</Mut> : null}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{liste.map((x) => <Pressable key={x.v} accessibilityRole="button" accessibilityLabel={x.ad} accessibilityState={{ selected: sec === x.v }} onPress={() => setSec(x.v)} style={{ width: en, borderRadius: 12, borderWidth: 3, borderColor: sec === x.v ? c.gold : 'transparent', overflow: 'hidden' }}><Resim src={gorselKaynak(x.v)!} style={{ borderRadius: 9 }} />
      {kat === 'Benim' ? <View style={{ position: 'absolute', right: 0, top: 0, backgroundColor: '#050a18b0', borderBottomLeftRadius: 10 }}><IconBtn n="trash" s={17} k="#fff" label="Fotoğrafı sil" onPress={() => { void (async () => { if (d.gorsel === x.v) await M.gorselSec(null); await db.storage.from('yayin-gorsel').remove([x.v]); if (sec === x.v) setSec(null); await kendi.reload(); })().catch((e) => toast(hata(e), true)); }} /></View> : null}</Pressable>)}</View>
    <Btn icon="broadcast" title={canli ? 'Yayında göster' : 'Bu görseli kullan'} disabled={!sec || sec === d.gorsel} onPress={() => goster(sec)} /><Row gap={8}><Btn small kind="line" icon="device-mobile" title="Telefonumdan seç" style={{ flex: 1 }} onPress={yukle} />{d.gorsel ? <Btn small kind="line" icon="x" title="Kaldır" style={{ flex: 1 }} onPress={() => goster(null)} /> : null}</Row></Sheet>;
}

// ---- Efektler ve ses ayarları ----------------------------------------------
export function EfektSheet({ open, onClose, hazirla }: P & { hazirla: () => Promise<void> }) {
  const d = useDurum(); const toast = useToast(); const cal = (ad: string) => void hazirla().then(() => { if (!d.ayar.kanal.efekt.acik) M.kanalAyar('efekt', { acik: true }); M.efekt(ad); }).catch((e) => toast(hata(e), true));
  return <Sheet open={open} onClose={onClose} title="Efektler"><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{EFEKTLER.map((x) => <Pressable key={x.ad} accessibilityRole="button" accessibilityLabel={x.t} onPress={() => cal(x.ad)} style={({ pressed }) => ({ width: '30.5%', height: 84, borderRadius: 14, borderWidth: 1, borderColor: '#e46bff88', backgroundColor: pressed ? '#33205e' : '#1b1746', alignItems: 'center', justifyContent: 'center', gap: 6 })}><Icon n={x.n} s={28} k="#e9a5ff" /><T w={600} s={14}>{x.t}</T></Pressable>)}</View>
    <Btn small kind="line" icon="stop" title="Efekti durdur" onPress={M.efektSus} /><Mut>Dokununca bir kez çalar. Ses düzeyini konsoldaki Efekt kanalından ayarla.</Mut></Sheet>;
}
export function AyarSheet({ open, onClose, birak }: P & { birak?: React.ReactNode }) {
  const d = useDurum(); const a = d.ayar; const ad = PROFILLER.find((x) => x.ad === d.profil)!.t;
  return <Sheet open={open} onClose={onClose} title="Ses ayarları"><Mut>{ad} profili için kaydedilir.</Mut>
    <Toggle title="Konuşunca müziği kıs" sub="Konuşman bitince eski sesine yumuşakça döner." value={a.kis} onChange={(v) => M.ayarla({ kis: v })} />{a.kis ? <Surgu baslik="Konuşurken müzik" deger={a.kisSeviye} degis={(v) => M.ayarla({ kisSeviye: v })} /> : null}
    <Toggle title="Gürültü azaltma" sub="Telefonun kendi süzgeci, destekliyorsa çalışır." value={a.gurultu} onChange={(v) => M.ayarla({ gurultu: v })} /><Toggle title="Yankı engelleme" sub="Hoparlörden çıkan ses mikrofona dönmesin." value={a.yankiEngel} onChange={(v) => M.ayarla({ yankiEngel: v })} />
    <Toggle title="Sustuğumda arka sesi kes" sub="Mikrofon açıkken konuşmadığın anlarda çevre sesi kısılır." value={a.kapi} onChange={(v) => M.ayarla({ kapi: v })} /><Toggle title="Sesimi dengele" sub="Kısık konuşursan yükseltir." value={a.otoSes} onChange={(v) => M.ayarla({ otoSes: v })} />
    <Surgu baslik="Cami yankısı" alt="Kur'an tilaveti ve kaside için." deger={a.yanki} enCok={60} degis={(v) => M.ayarla({ yanki: v })} /><Surgu baslik="Telefondaki ses" alt="Yalnızca senin duyduğun ses. Yayını etkilemez." deger={d.yerel} degis={M.yerelSes} />{Platform.OS === 'android' ? <Btn small kind="line" icon="lightning" title="Ekran kapanınca kesiliyorsa pil iznini aç" onPress={() => IntentLauncher.startActivityAsync('android.settings.APPLICATION_DETAILS_SETTINGS', { data: `package:${Application.applicationId}` }).then(() => {})} /> : null}{birak}<Btn small kind="text" title={`${ad} profilini ilk hâline getir`} onPress={M.profilSifirla} /></Sheet>;
}
const Sec = <X extends number>({ l, v, on }: { l: [X, string][]; v: X; on: (x: X) => void }) => <Row gap={7}>{l.map(([x, t]) => <Pill key={x} title={t} on={x === v} onPress={() => on(x)} />)}</Row>;
/** Kayıt ve kalite. Yatay ekranda sağ panelde, dik ekranda pencerede açılır. */
export function KayitIci({ hazirla, k = 1 }: { hazirla: () => Promise<void>; k?: number }) {
  const d = useDurum(); const toast = useToast(); const sn = useOlcu((o) => Math.floor(o.kayit / 1000)); const t = `${String(Math.floor(sn / 3600)).padStart(2, '0')}:${String(Math.floor((sn % 3600) / 60)).padStart(2, '0')}:${String(sn % 60).padStart(2, '0')}`;
  return <View style={{ alignItems: 'center', gap: 6 * k }}><Row gap={8}><Icon n="record" s={18 * k} k={d.kayitta ? '#ff5a4d' : '#44557f'} /><T w={700} s={23 * k} maxFontSizeMultiplier={1.1}>{t}</T></Row><Btn small kind={d.kayitta ? 'line' : 'red'} icon={d.kayitta ? 'stop' : 'record'} title={d.kayitta ? 'Kaydı durdur' : 'Kaydı başlat'} onPress={async () => { if (d.kayitta) { const yer = await M.kayitBitir(); toast(`Kayıt telefonuna kondu: ${yer}`); } else { await hazirla(); await M.kayitBasla(); } }} /></View>;
}
export function KayitSheet({ open, onClose, hazirla, canli }: P & { hazirla: () => Promise<void>; canli: boolean }) {
  const d = useDurum(); return <Sheet open={open} onClose={onClose} title="Kayıt ve kalite"><KayitIci hazirla={hazirla} /><Mut style={{ textAlign: 'center' }}>Yayına giden ses telefonunun Müzik klasörüne kaydedilir. Yayın kapalıyken de kayıt alabilirsin.</Mut><T w={700}>Kayıt kalitesi</T><Sec<KayitKalite> l={[[128, '128 kbps'], [192, '192 kbps'], [256, '256 kbps']]} v={d.kayitKalite} on={M.kayitKaliteSec} />
    <T w={700}>Yayın kalitesi</T><Sec<Kalite> l={[[48, '48 kbps'], [64, '64 kbps'], [96, '96 kbps']]} v={d.kalite} on={(x) => void M.kaliteSec(x)} /><Mut>Yüksek kalite daha çok internet harcar. 64 kbps konuşma ve ilahi için yeterlidir.</Mut>
    <T w={700}>Yayına giden ses</T><Cizgi h={12} /><Between><Mut>Bağlantı</Mut><T w={600}>{!canli ? 'Yayın kapalı' : d.koptu ? 'Koptu, yeniden deneniyor' : d.bekleyen > 1 ? 'Zayıf' : 'İyi'}</T></Between><Between><Mut>Bekleyen parça</Mut><T w={600}>{d.bekleyen}</T></Between><Between><Mut>Dinleyiciye gecikme</Mut><T w={600}>{d.gecikme ? `yaklaşık ${Math.round(d.gecikme / 1000)} sn` : '-'}</T></Between></Sheet>;
}

// ---- Sohbet, istekler, katılımcılar ----------------------------------------
type Istek = { id: number; author_name: string; body: string; created_at: string }; type Dinleyen = { toplam: number; misafir: number; uyeler: { id: string; ad: string; foto: string | null }[] };
export function SohbetSheet({ open, onClose, kanal, msgs, istekler, istekBitti, bul }: P & { kanal: string; msgs: Msg[]; istekler: Istek[]; istekBitti: () => Promise<unknown>; bul: (x: Istek) => void }) {
  const toast = useToast(); const i = useSafeAreaInsets(); const [s, setS] = useState<'sohbet' | 'istek' | 'kisi'>('sohbet'); const [t, setT] = useState(''); const [sec, setSec] = useState<Msg | null>(null); const uid = useAuth().session?.user.id;
  const k = useLoad(() => (open && s === 'kisi' ? rpc<Dinleyen>('dinleyenler', { p_channel: kanal }) : Promise.resolve(null)), [open, s, kanal]); const { reload } = k; useEffect(() => { if (!open || s !== 'kisi') return; const z = setInterval(() => void reload(), 10000); return () => clearInterval(z); }, [open, s, reload]);
  const yolla = () => { const b = t.trim(); if (!b) return; setT(''); rpc('radio_send', { p_channel: kanal, p_body: b, p_kind: 'mesaj' }).catch((e) => { setT(b); toast(hata(e), true); }); };
  const mod = (a: string, m: string, dk?: number) => { const x = sec!; setSec(null); rpc('radio_moderate', { p_message: x.id, p_action: a, ...(dk ? { p_minutes: dk } : {}) }).then(() => toast(m)).catch((e) => toast(hata(e), true)); };
  return <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end' }}><Pressable accessibilityLabel="Kapat" onPress={onClose} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#050a18cc' }} />
    <View style={{ backgroundColor: '#101d3c', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, borderColor: '#a9853f', height: '84%', width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 10 + i.bottom }}>
      <Row gap={6} style={{ paddingTop: 10, paddingBottom: 8 }}><Pill title="Sohbet" on={s === 'sohbet'} onPress={() => setS('sohbet')} /><Pill title={`İstekler ${istekler.length || ''}`.trim()} on={s === 'istek'} onPress={() => setS('istek')} /><Pill title="Dinleyenler" on={s === 'kisi'} onPress={() => setS('kisi')} /><View style={{ flex: 1 }} /><IconBtn n="x" label="Sohbeti kapat" onPress={onClose} /></Row>
      {s === 'sohbet' ? <><FlatList style={{ flex: 1 }} inverted={msgs.length > 0} data={msgs} keyExtractor={(m) => String(m.id)} keyboardShouldPersistTaps="handled" ListEmptyComponent={<Empty icon="chats-circle" title="Henüz mesaj yok" />} renderItem={({ item: m }) => <Pressable accessibilityLabel={`${m.author_name}: ${m.body}`} onPress={() => m.user_id !== uid && setSec(sec?.id === m.id ? null : m)} style={{ paddingVertical: 6 }}><T><T w={700} k={m.user_id === uid ? '#8fe0ae' : c.goldL}>{m.author_name} </T>{KIND[m.kind] ? <T k="#8fd0e0" s={13}>{KIND[m.kind]}: </T> : null}{m.body}</T>{sec?.id === m.id ? <Row gap={8} style={{ marginTop: 6 }}><Btn small kind="line" icon="trash" title="Sil" onPress={() => mod('delete', 'Mesaj silindi.')} /><Btn small kind="line" icon="speaker-simple-slash" title="1 saat sustur" onPress={() => mod('mute', 'Bir saat susturuldu.', 60)} /></Row> : null}</Pressable>} />
        <Row gap={4} style={{ paddingTop: 8 }}><Field style={{ flex: 1 }} placeholder="Dinleyicilere yaz" value={t} onChangeText={setT} maxLength={500} onSubmitEditing={yolla} returnKeyType="send" /><IconBtn n="paper-plane-right" label="Gönder" onPress={yolla} /></Row></> :
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 10, paddingBottom: 14 }}>{s === 'istek' ? (istekler.length ? istekler.map((x) => <View key={x.id} style={{ borderBottomWidth: 1, borderColor: '#22325c', paddingBottom: 9, gap: 6 }}><Between><T w={700} k={c.goldL}>{x.author_name}</T><Mut>{ago(x.created_at)}</Mut></Between><T>{x.body}</T><Row gap={8}><Btn small icon="magnifying-glass" title="Bul ve çal" onPress={() => bul(x)} /><Btn small kind="text" title="Kaldır" onPress={async () => { await rpc('song_request_set', { p_id: x.id, p_status: 'dismissed' }); await istekBitti(); }} /></Row></View>) : <Empty icon="music-notes" title="Yeni istek yok" sub="Dinleyiciler “İlahi iste” dediğinde burada görünür." />) :
          !k.data ? (k.error ? <Mut>{k.error}</Mut> : <Loading />) : <><T w={700}>{k.data.toplam} dinleyici</T>{k.data.uyeler.map((x) => <Row key={x.id}><Avatar url={x.foto} name={x.ad} s={36} /><T w={600}>{x.ad}</T></Row>)}{k.data.misafir ? <Mut>{k.data.uyeler.length ? 've ' : ''}{k.data.misafir} misafir</Mut> : null}<Mut>Bu listeyi yalnızca sen ve yönetim görür.</Mut></>}</ScrollView>}
    </View></KeyboardAvoidingView></Modal>;
}
