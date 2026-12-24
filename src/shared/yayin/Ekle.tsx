import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File as FsFile, Paths } from 'expo-file-system';
import React, { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { db, hata, q, rpc } from '../api';
import { useAuth } from '../auth';
import { trackTitle } from '../queue';
import { useLoad } from '../useLoad';
import { Between, Btn, c, Empty, Field, IconBtn, Loading, mmss, Mut, Pill, Row, Sheet, T, Toggle, useToast } from '../ui';
import { KAT, type Track } from './Arsiv';
import { pickAudio, uploadTrack, type Picked } from './yukle';

export const fold = (x: string) => x.replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').replace(/ı/g, 'i');
type Ekle = (ids: string[], how: 'now' | 'next' | 'add', loop?: boolean) => Promise<void>;
/** Listeyi sunucudaki sıraya bırakır: yayın, uygulama kapansa da sürer. */
type Sunucu = (ids: string[], tekrar: boolean) => Promise<void>;
const SES = /\.(mp3|m4a|aac|ogg|wav)$/i;
/** Seçilen klasörün (alt klasörleriyle) bütün ses dosyaları. */
async function klasor(): Promise<Picked[]> {
  const dir = await Directory.pickDirectoryAsync().catch(() => null); if (!dir) return []; const out: Picked[] = [];
  const walk = (d: Directory, depth: number) => { for (const x of d.list()) { if (out.length >= 150) return; if (x instanceof Directory) { if (depth < 3) walk(x, depth + 1); } else if (SES.test(decodeURIComponent(x.name))) out.push({ uri: x.uri, name: decodeURIComponent(x.name).split('/').pop()!, size: x.size ?? 0 }); } };
  walk(dir, 0); return out.sort((a, b) => a.name.localeCompare(b.name, 'tr', { numeric: true }));
}
/** Telefondan seç, yükle, yüklendikçe sıraya koy. */
export function TelefondanSheet({ open, onClose, staff, ekle, done }: { open: boolean; onClose: () => void; staff: boolean; ekle?: Ekle; done: () => Promise<unknown> }) {
  const toast = useToast(); const uid = useAuth().session!.user.id; const [files, setFiles] = useState<Picked[]>([]); const [cat, setCat] = useState('ilahi'); const [ok, setOk] = useState(false); const [once, setOnce] = useState(false); const [ortak, setOrtak] = useState(true); const [st, setSt] = useState<{ i: number; p: number } | null>(null);
  useEffect(() => { void AsyncStorage.getItem('yayin-hakki').then((x) => { if (x) { setOk(true); setOnce(true); } }).catch(() => {}); }, []);
  const add = (f: Picked[]) => { if (!f.length) return; setFiles((o) => [...o, ...f.filter((x) => !o.some((y) => y.uri === x.uri))]); };
  const close = () => { if (st) return toast('Yükleme sürüyor, bitmesini bekle.', true); setFiles([]); onClose(); };
  const go = async () => {
    const bad: string[] = []; let good = 0; void AsyncStorage.setItem('yayin-hakki', '1').catch(() => {}); setOnce(true);
    for (let i = 0; i < files.length; i++) { setSt({ i, p: 0 }); let f = files[i];
      try { if (f.uri.startsWith('content://')) { const t = new FsFile(Paths.cache, `yukle-${Date.now()}.${f.name.split('.').pop()}`); await new FsFile(f.uri).copy(t); f = { ...f, uri: t.uri, size: t.size }; }
        const id = await uploadTrack(f, cat, uid, staff && ortak, (p) => setSt({ i, p })); good++; if (ekle) await ekle([id], 'add');
        if (f.uri.includes('yukle-')) new FsFile(f.uri).delete(); } catch (e) { bad.push(`${f.name}: ${hata(e)}`); } }
    setSt(null); setFiles([]); await done(); toast(bad.length ? `${good} parça eklendi, ${bad.length} parça eklenemedi. ${bad[0]}` : ekle ? `${good} parça yayın sırasına eklendi.` : `${good} parça yüklendi.`, bad.length > 0); if (good) onClose();
  };
  return <Sheet open={open} onClose={close} title={Platform.OS === 'web' ? 'Bilgisayardan ekle' : 'Telefondan ekle'}>
    <Btn icon="music-notes" kind={files.length ? 'line' : 'gold'} title="Dosyaları seç" onPress={async () => add(await pickAudio())} />{Platform.OS !== 'web' ? <Btn icon="list-plus" kind="line" title="Bütün klasörü seç" onPress={async () => { const f = await klasor(); if (!f.length) toast('Bu klasörde ses dosyası bulunamadı.', true); add(f); }} /> : null}
    {files.length ? <><T w={700}>{files.length} parça seçildi</T>{files.slice(0, 30).map((f) => <Row key={f.uri} gap={4}><T style={{ flex: 1 }} numberOfLines={1}>{trackTitle(f.name)}</T>{st ? null : <IconBtn n="x" s={15} k={c.mut} label="Çıkar" onPress={() => setFiles(files.filter((x) => x !== f))} />}</Row>)}{files.length > 30 ? <Mut>ve {files.length - 30} parça daha</Mut> : null}
      <Row style={{ flexWrap: 'wrap' }} gap={7}>{KAT.map(([a, b]) => <Pill key={a} title={b} on={cat === a} onPress={() => setCat(a)} />)}</Row>
      {once ? null : <Toggle title="Eklediğim kayıtları yayınlama hakkım var" sub="Bir kez onaylaman yeterli, tekrar sorulmaz." value={ok} onChange={setOk} />}
      {staff ? <Toggle title="Ortak arşive ekle" sub="İlahiler istek radyosunda çalar, üyeler de kullanabilir." value={ortak} onChange={setOrtak} /> : null}
      {st ? <View style={{ gap: 6 }}><Mut>{st.i + 1} / {files.length} yükleniyor. Bu ekranı kapatma.</Mut><View style={{ height: 8, borderRadius: 4, backgroundColor: '#26365c' }}><View style={{ height: 8, borderRadius: 4, width: `${st.p * 100}%`, backgroundColor: c.gold }} /></View></View> : null}
      <Btn icon={ekle ? 'play' : 'upload-simple'} title={ekle ? 'Yükle ve çal' : 'Yükle'} disabled={!ok} onPress={go} /></> : <Mut>MP3, M4A, AAC, OGG ve WAV olur. Dosya başına en çok 50 MB.</Mut>}
  </Sheet>;
}
/** Yükleme gerektirmeyen 114 sure. */
export function KuranSheet({ open, onClose, ekle, sunucu }: { open: boolean; onClose: () => void; ekle: Ekle; sunucu?: Sunucu }) {
  const toast = useToast(); const [who, setWho] = useState<string | null>(null); const [s, setS] = useState('');
  const l = useLoad(async () => (open ? await q<Track[]>(db.from('radio_tracks').select('*').eq('category', 'kuran').like('path', 'https://%').order('path').limit(1000)) : null), [open]);
  const names = [...new Set((l.data ?? []).map((t) => t.artist!))]; const cur = who ?? names[0]; const list = (l.data ?? []).filter((t) => t.artist === cur); const show = s ? list.filter((t) => fold(t.title).includes(fold(s))) : list;
  const add = async (t: Track, how: 'now' | 'add') => { await ekle([t.id], how); toast(how === 'now' ? `${t.title} çalıyor.` : `${t.title} sıraya eklendi.`); };
  return <Sheet open={open} onClose={onClose} title="Hazır Kur'an listesi">{!l.data ? (l.error ? <Mut>{l.error}</Mut> : <Loading />) : !names.length ? <Empty icon="book-open-text" title="Liste henüz hazır değil" /> : <><Mut>Okuyan</Mut><Row style={{ flexWrap: 'wrap' }} gap={7}>{names.map((n) => <Pill key={n} title={n} on={n === cur} onPress={() => setWho(n)} />)}</Row>
    {sunucu ? <><Btn icon="play" title="Baştan sona konsoldan çal" onPress={async () => { await ekle(list.map((t) => t.id), 'now', true); toast('114 sure listeye alındı.'); onClose(); }} /><Btn small kind="line" icon="moon" title="Telefon kapalıyken de çalsın" onPress={async () => { await sunucu(list.map((t) => t.id), true); onClose(); }} /></> : <Btn icon="play" title="Baştan sona çal" onPress={async () => { await ekle(list.map((t) => t.id), 'now', true); toast('Hatim yayını başladı. Uygulamayı kapatsan da sürer.'); onClose(); }} />}<Field icon="magnifying-glass" placeholder="Sure ara" value={s} onChangeText={setS} />
    {show.map((t) => <Between key={t.id} style={{ borderBottomWidth: 1, borderColor: '#22325c', paddingBottom: 6 }}><View style={{ flex: 1 }}><T w={600}>{t.title}</T><Mut>{mmss(t.duration_ms)}</Mut></View><Btn small icon="play" title="Çal" onPress={() => add(t, 'now')} /><Btn small kind="line" icon="plus" title="Sıraya" onPress={() => add(t, 'add')} /></Between>)}</>}</Sheet>;
}
/** Yüklenmiş dosyalar (kendi dosyaların ve ortak arşiv). */
export function ArsivSheet({ open, onClose, ekle, ara, telefon, sunucu }: { open: boolean; onClose: () => void; ekle: Ekle; ara: string; telefon: () => void; sunucu?: Sunucu }) {
  const toast = useToast(); const [s, setS] = useState(''); const [k, setK] = useState<string | null>(null); useEffect(() => { if (open) setS(ara); }, [open, ara]);
  const l = useLoad(async () => (open ? await q<Track[]>(db.from('radio_tracks').select('*').not('path', 'like', 'https://%').order('created_at', { ascending: false }).limit(1000)) : null), [open]);
  const words = fold(s).split(/\s+/).filter((w) => w.length > 1); const list = (l.data ?? []).filter((t) => !k || t.category === k).map((t) => ({ t, n: words.filter((w) => fold(`${t.title} ${t.artist ?? ''}`).includes(w)).length })).filter((x) => !words.length || x.n > 0).sort((a, b) => b.n - a.n).map((x) => x.t);
  const add = async (t: Track, how: 'now' | 'next' | 'add') => { await ekle([t.id], how); toast(how === 'now' ? 'Çalıyor.' : how === 'next' ? 'Sıradaki parça oldu.' : 'Sıraya eklendi.'); };
  return <Sheet open={open} onClose={onClose} title="Arşiv"><Btn icon="upload-simple" kind="line" title={Platform.OS === 'web' ? 'Bilgisayardan ekle' : 'Telefondan ekle'} onPress={telefon} />{!l.data ? (l.error ? <Mut>{l.error}</Mut> : <Loading />) : !l.data.length ? <Empty icon="music-notes" title="Henüz yüklenmiş parça yok" sub="Yukarıdaki düğmeyle telefonundaki ilahileri ekle." /> : <>
    <Field icon="magnifying-glass" placeholder="Parça ara" value={s} onChangeText={setS} /><Row style={{ flexWrap: 'wrap' }} gap={7}><Pill title="Hepsi" on={!k} onPress={() => setK(null)} />{KAT.map(([a, b]) => <Pill key={a} title={b} on={k === a} onPress={() => setK(a)} />)}</Row>
    {list.length > 1 ? <Btn icon="play" title={`Listeyi çal (${Math.min(list.length, 300)} parça)`} onPress={async () => { await ekle(list.slice(0, 300).map((t) => t.id), 'now', true); onClose(); }} /> : !list.length ? <Empty icon="magnifying-glass" title="Eşleşen parça yok" /> : null}{sunucu && list.length > 1 ? <Btn small kind="line" icon="moon" title="Telefon kapalıyken de çalsın" onPress={() => sunucu(list.slice(0, 300).map((t) => t.id), true)} /> : null}
    {list.slice(0, 100).map((t) => <View key={t.id} style={{ borderBottomWidth: 1, borderColor: '#22325c', paddingBottom: 8, gap: 6 }}><Between><T w={600} style={{ flex: 1 }} numberOfLines={2}>{t.title}</T><Mut>{mmss(t.duration_ms)}</Mut></Between><Row gap={7}><Btn small icon="play" title="Çal" onPress={() => add(t, 'now')} /><Btn small kind="line" title="Sıradaki" onPress={() => add(t, 'next')} /><Btn small kind="line" icon="plus" title="Sona ekle" onPress={() => add(t, 'add')} /></Row></View>)}</>}</Sheet>;
}
export async function djEkle(sid: string, ids: string[], how: 'now' | 'next' | 'add', loop = false) {
  if (ids.length > 1) await rpc('dj_play', { p_stream: sid, p_tracks: ids, p_loop: loop }); else await rpc('dj_add', { p_stream: sid, p_track: ids[0], p_action: how });
}
