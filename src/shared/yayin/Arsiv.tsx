import React, { useState } from 'react';
import { FlatList, Platform, View } from 'react-native';
import { db, hata, q } from '../api';
import { useAuth } from '../auth';
import { sor } from '../sor';
import { useLoad } from '../useLoad';
import { Btn, Empty, Field, IconBtn, Loading, mmss, Mut, Pill, Row, Screen, Sheet, T, Toggle, useToast } from '../ui';
import { TelefondanSheet } from './Ekle';
export type Track = { id: string; title: string; artist: string | null; category: string; path: string; duration_ms: number; size_bytes: number; uploaded_by: string | null; shared: boolean };
export const KAT: [string, string][] = [['ilahi', 'İlahi'], ['kuran', "Kur'an"], ['sohbet', 'Sohbet'], ['dua', 'Dua'], ['ezan', 'Ezan'], ['diger', 'Diğer']];
const mb = (n: number) => `${(n / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB`;
/** Ekipte yüklenen bütün dosyalar, üyede yalnızca kendi dosyaları. */
export function ArsivScreen({ rank = 0, back }: { rank?: number; back?: () => void }) {
  const staff = rank >= 2; const toast = useToast(); const uid = useAuth().session!.user.id; const [ekle, setEkle] = useState(false); const [s, setS] = useState(''); const [k, setK] = useState<string | null>(null); const [ed, setEd] = useState<Track | null>(null);
  const l = useLoad(() => { const b = db.from('radio_tracks').select('*').not('path', 'like', 'https://%'); return q<Track[]>((staff ? b : b.eq('uploaded_by', uid)).order('created_at', { ascending: false }).limit(1000)); }, [staff, uid]);
  const list = (l.data ?? []).filter((t) => (!k || t.category === k) && `${t.title} ${t.artist ?? ''}`.toLocaleLowerCase('tr').includes(s.toLocaleLowerCase('tr'))); const total = (l.data ?? []).reduce((n, t) => n + t.size_bytes, 0);
  return <Screen title={staff ? 'Arşiv' : 'Dosyalarım'} back={back} scroll={false}>
    <View style={{ gap: 10, paddingBottom: 8 }}><Btn icon="upload-simple" title={Platform.OS === 'web' ? 'Bilgisayardan ekle' : 'Telefondan ekle'} onPress={() => setEkle(true)} /><Mut>{l.data?.length ?? 0} parça, {mb(total)} / {staff ? '1 GB ücretsiz alan' : '50 MB'}{staff ? ". Hazır Kur'an listesi Yayın ekranında." : ''}</Mut>{l.data?.length ? <><Field icon="magnifying-glass" placeholder="Ara" value={s} onChangeText={setS} /><Row style={{ flexWrap: 'wrap' }} gap={7}><Pill title="Hepsi" on={!k} onPress={() => setK(null)} />{KAT.map(([a, b]) => <Pill key={a} title={b} on={k === a} onPress={() => setK(a)} />)}</Row></> : null}</View>
    <FlatList data={list} keyExtractor={(t) => t.id} onRefresh={() => void l.reload()} refreshing={false} contentContainerStyle={{ paddingBottom: 20 }} ListEmptyComponent={l.loading ? <Loading /> : <Empty icon="music-notes" title={l.error ?? 'Henüz parça yok'} sub={staff ? 'Telefonundaki ilahileri tek tek ya da klasör olarak ekle.' : 'Telefonundaki dosyaları ekle, kanalında çal. En çok 40 dosya.'} />}
      renderItem={({ item: t }) => <Row style={{ minHeight: 60, borderBottomWidth: 1, borderColor: '#1f2e55' }}><View style={{ flex: 1 }}><T w={600} numberOfLines={1}>{t.title}</T><Mut>{[t.artist, KAT.find((x) => x[0] === t.category)?.[1], mmss(t.duration_ms), mb(t.size_bytes), staff && t.shared ? 'ortak' : null].filter(Boolean).join(' · ')}</Mut></View><IconBtn n="pencil-simple" s={19} label="Düzenle" onPress={() => setEd(t)} /></Row>} />
    <TelefondanSheet open={ekle} onClose={() => setEkle(false)} staff={staff} done={l.reload} />
    <Sheet open={!!ed} onClose={() => setEd(null)} title="Parçayı düzenle">{ed ? <><Field placeholder="Parça adı" value={ed.title} onChangeText={(x) => setEd({ ...ed, title: x })} maxLength={120} /><Field placeholder="Okuyan" value={ed.artist ?? ''} onChangeText={(x) => setEd({ ...ed, artist: x })} maxLength={80} /><Row style={{ flexWrap: 'wrap' }} gap={7}>{KAT.map(([a, b]) => <Pill key={a} title={b} on={ed.category === a} onPress={() => setEd({ ...ed, category: a })} />)}</Row>
      {staff ? <Toggle title="Ortak arşivde" sub="İstek radyosunda çalar, üyeler de kullanabilir." value={ed.shared} onChange={(v) => setEd({ ...ed, shared: v })} /> : null}
      <Btn title="Kaydet" onPress={async () => { await q(db.from('radio_tracks').update({ title: ed.title.trim(), artist: ed.artist?.trim() || null, category: ed.category, ...(staff ? { shared: ed.shared } : {}) }).eq('id', ed.id)); setEd(null); await l.reload(); }} />
      {rank >= 3 || ed.uploaded_by === uid ? <Btn kind="red" icon="trash" title="Sil" onPress={() => sor('Parça silinsin mi?', 'Şu an sıradaysa dinleyiciler bu parçayı duyamaz.', 'Sil', () => { const t = ed; setEd(null); void (async () => { await q(db.from('radio_tracks').delete().eq('id', t.id)); await db.storage.from('radio-library').remove([t.path]); await l.reload(); })().catch((e) => toast(hata(e), true)); })} /> : null}</> : null}</Sheet>
  </Screen>;
}
