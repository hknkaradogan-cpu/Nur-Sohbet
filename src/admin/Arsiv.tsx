import React, { useState } from 'react';
import { FlatList, View } from 'react-native';
import { db, hata, q } from '../shared/api';
import { useAuth } from '../shared/auth';
import { useLoad } from '../shared/useLoad';
import { Btn, c, Empty, Field, IconBtn, Loading, mmss, Mut, Pill, Row, Screen, Sheet, T, Toggle, useToast } from '../shared/ui';
import { sor } from '../shared/sor';
import { useMe } from './ctx';
import { pickAudio, uploadTrack, type Picked } from './yukle';
export type Track = { id: string; title: string; artist: string | null; category: string; path: string; duration_ms: number; size_bytes: number; uploaded_by: string | null };
export const KAT: [string, string][] = [['ilahi', 'İlahi'], ['kuran', "Kur'an"], ['sohbet', 'Sohbet'], ['dua', 'Dua'], ['ezan', 'Ezan'], ['diger', 'Diğer']];
const mb = (n: number) => `${(n / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB`;
export function ArsivScreen() {
  const toast = useToast(); const { session } = useAuth(); const { me } = useMe(); const uid = session!.user.id;
  const l = useLoad(() => q<Track[]>(db.from('radio_tracks').select('*').order('created_at', { ascending: false }).limit(1000)));
  const [files, setFiles] = useState<Picked[]>([]); const [cat, setCat] = useState('ilahi'); const [ok, setOk] = useState(false); const [st, setSt] = useState<{ i: number; p: number } | null>(null); const [s, setS] = useState(''); const [k, setK] = useState<string | null>(null); const [ed, setEd] = useState<Track | null>(null);
  const list = (l.data ?? []).filter((t) => (!k || t.category === k) && `${t.title} ${t.artist ?? ''}`.toLocaleLowerCase('tr').includes(s.toLocaleLowerCase('tr'))); const total = (l.data ?? []).reduce((n, t) => n + t.size_bytes, 0);
  const upload = async () => { const bad: string[] = []; let good = 0; for (let i = 0; i < files.length; i++) { setSt({ i, p: 0 }); try { await uploadTrack(files[i], cat, uid, (p) => setSt({ i, p })); good++; } catch (e) { bad.push(`${files[i].name}: ${hata(e)}`); } } setSt(null); setFiles([]); setOk(false); await l.reload(); toast(bad.length ? `${good} parça yüklendi. ${bad.length} parça yüklenemedi: ${bad[0]}` : `${good} parça yüklendi.`, bad.length > 0); };
  return <Screen title="Müzik arşivi" scroll={false}>
    <View style={{ gap: 10, paddingBottom: 8 }}><Btn icon="upload-simple" title="MP3 yükle" onPress={async () => setFiles(await pickAudio())} /><Mut>{l.data?.length ?? 0} parça, {mb(total)} / 1 GB ücretsiz alan</Mut><Field icon="magnifying-glass" placeholder="Ara" value={s} onChangeText={setS} /><Row style={{ flexWrap: 'wrap' }} gap={7}><Pill title="Hepsi" on={!k} onPress={() => setK(null)} />{KAT.map(([a, b]) => <Pill key={a} title={b} on={k === a} onPress={() => setK(a)} />)}</Row></View>
    <FlatList data={list} keyExtractor={(t) => t.id} onRefresh={() => void l.reload()} refreshing={false} contentContainerStyle={{ paddingBottom: 20 }} ListEmptyComponent={l.loading ? <Loading /> : <Empty icon="music-notes" title={l.error ?? 'Parça yok'} sub="Telefonundan ya da bilgisayardan MP3 yükleyebilirsin." />}
      renderItem={({ item: t }) => <Row style={{ minHeight: 60, borderBottomWidth: 1, borderColor: '#1f2e55' }}><View style={{ flex: 1 }}><T w={600} numberOfLines={1}>{t.title}</T><Mut>{[t.artist, KAT.find((x) => x[0] === t.category)?.[1], mmss(t.duration_ms), mb(t.size_bytes)].filter(Boolean).join(' · ')}</Mut></View><IconBtn n="pencil-simple" s={19} label="Düzenle" onPress={() => setEd(t)} /></Row>} />
    <Sheet open={files.length > 0} onClose={() => { if (!st) setFiles([]); }} title={`${files.length} parça seçildi`}>{files.slice(0, 6).map((f) => <T key={f.uri} numberOfLines={1}>{f.name}</T>)}{files.length > 6 ? <Mut>ve {files.length - 6} parça daha</Mut> : null}
      <Mut>Tür</Mut><Row style={{ flexWrap: 'wrap' }} gap={7}>{KAT.map(([a, b]) => <Pill key={a} title={b} on={cat === a} onPress={() => setCat(a)} />)}</Row><Toggle title="Bu kayıtları yayınlama hakkım var" sub="Telifli ilahileri izinsiz yayınlamak kanalın kapanmasına yol açabilir." value={ok} onChange={setOk} />
      {st ? <View style={{ gap: 6 }}><Mut>{st.i + 1} / {files.length} yükleniyor</Mut><View style={{ height: 8, borderRadius: 4, backgroundColor: '#26365c' }}><View style={{ height: 8, borderRadius: 4, width: `${st.p * 100}%`, backgroundColor: c.gold }} /></View></View> : null}<Btn title="Yükle" icon="upload-simple" disabled={!ok} onPress={upload} /></Sheet>
    <Sheet open={!!ed} onClose={() => setEd(null)} title="Parçayı düzenle">{ed ? <><Field placeholder="Parça adı" value={ed.title} onChangeText={(x) => setEd({ ...ed, title: x })} maxLength={120} /><Field placeholder="Okuyan" value={ed.artist ?? ''} onChangeText={(x) => setEd({ ...ed, artist: x })} maxLength={80} /><Row style={{ flexWrap: 'wrap' }} gap={7}>{KAT.map(([a, b]) => <Pill key={a} title={b} on={ed.category === a} onPress={() => setEd({ ...ed, category: a })} />)}</Row>
      <Btn title="Kaydet" onPress={async () => { await q(db.from('radio_tracks').update({ title: ed.title.trim(), artist: ed.artist?.trim() || null, category: ed.category }).eq('id', ed.id)); setEd(null); await l.reload(); }} />
      {(me?.rank ?? 0) >= 3 || ed.uploaded_by === uid ? <Btn kind="red" icon="trash" title="Arşivden sil" onPress={() => sor('Parça silinsin mi?', 'Şu an sıradaysa dinleyiciler bu parçayı duyamaz.', 'Sil', () => { const t = ed; setEd(null); void (async () => { await q(db.from('radio_tracks').delete().eq('id', t.id)); await db.storage.from('radio-library').remove([t.path]); await l.reload(); })().catch((e) => toast(hata(e), true)); })} /> : null}</> : null}</Sheet>
  </Screen>;
}
