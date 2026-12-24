import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { db, hata, rpc } from '../shared/api';
import { Avatar } from '../shared/avatar';
import { radio, refresh, useRadio } from '../shared/radio';
import { sor } from '../shared/sor';
import { NamazVaktiBar } from '../shared/Reklam';
import { useLoad } from '../shared/useLoad';
import { durum as konsol } from '../shared/studyo/motor';
import { gorselKaynak, Resim } from '../shared/studyo/gorseller';
import { ago, Between, Btn, c, Card, Empty, Field, Live, Loading, Mut, Pill, Row, Screen, T, useToast } from '../shared/ui';
import { Zil } from './Bildirimler';
import { useMe } from './ctx';
import { KanalForm } from './KanalForm';
import { Mesajlar } from './Moderasyon';
import { UyeDetay } from './Uyeler';
import { setKanal } from './Yayin';

export type KL = { id: string; slug: string; name: string; code: string | null; description: string | null; logo_url: string | null; is_active: boolean; owner_id: string | null; owner_name: string | null; listeners: number; stream_id: string | null; title: string | null; mode: string | null; status: string | null; is_auto: boolean | null; started_at: string | null; yedek: boolean; mesaj: number };
export const canli = (k: KL) => !!k.stream_id && !k.is_auto;
const durum = (k: KL) => !k.is_active ? (k.owner_id ? 'Durduruldu' : 'Gizli') : canli(k) ? (k.status === 'paused' ? 'Ara verildi' : k.mode === 'mic' ? 'Canlı yayında' : k.mode === 'youtube' ? 'YouTube yayında' : 'Yayında') : k.stream_id || k.yedek ? 'Kendi kendine çalıyor' : 'Kapalı';
type Liste = { total: number; canli: number; rows: KL[] };
/** Bütün kanallar; yayın başlayıp bitince kendiliğinden yenilenir. Kanal sayısında sınır yoktur, liste sayfa sayfa gelir. */
export function useKanalListesi(on = true, arama = '', filtre = 'hepsi') {
  const [ek, setEk] = useState<KL[]>([]); const l = useLoad(async () => (on ? await rpc<Liste>('staff_kanal_ara', { p_search: arama, p_filter: filtre }) : { total: 0, canli: 0, rows: [] }), [on, arama, filtre]); const { reload } = l;
  useEffect(() => setEk([]), [arama, filtre]);
  useEffect(() => { if (!on) return; let b: ReturnType<typeof setTimeout> | undefined; const t = setInterval(() => void reload(), 20000); const x = db.channel('kanal-liste-' + Math.random()).on('postgres_changes', { event: '*', schema: 'public', table: 'radio_streams' }, () => { clearTimeout(b); b = setTimeout(() => void reload(), 700); }).subscribe(); return () => { clearInterval(t); clearTimeout(b); void db.removeChannel(x); }; }, [on, reload]);
  const ilk = l.data?.rows ?? []; const rows = [...ilk, ...ek.filter((x) => !ilk.some((y) => y.id === x.id))];
  const daha = async () => { const r = await rpc<Liste>('staff_kanal_ara', { p_search: arama, p_filter: filtre, p_offset: rows.length }); setEk((o) => [...o.filter((x) => !r.rows.some((y) => y.id === x.id)), ...r.rows]); };
  return { ...l, rows, total: l.data?.total ?? 0, canli: l.data?.canli ?? 0, daha: rows.length && rows.length < (l.data?.total ?? 0) ? daha : null };
}
const F = [['hepsi', 'Hepsi'], ['canli', 'Şu an yayında'], ['uye', 'Üye kanalları'], ['radyo', 'Yönetici kanalları'], ['dur', 'Durdurulan']] as const;
/** Kimliği bilinen kanalı açar (bildirimden, listeden ya da yeni kurulunca). */
export function KanalAc({ id, back }: { id: string; back: () => void }) {
  const l = useLoad(async () => (await rpc<Liste>('staff_kanal_ara', { p_id: id })).rows[0] ?? null, [id]); const { reload } = l;
  useEffect(() => { const t = setInterval(() => void reload(), 10000); return () => clearInterval(t); }, [reload]);
  if (!l.data) return <Screen title="Kanal" back={back}>{l.loading ? <Loading /> : <Empty icon="chats-circle" title={l.error ?? 'Bu kanal artık yok'} />}</Screen>;
  return <KanalDetay k={l.data} back={back} yenile={reload} />;
}
export function KanallarScreen() {
  const [f, setF] = useState<string>('hepsi'); const [s, setS] = useState(''); const [ac, setAc] = useState<string | null>(null); const [yeni, setYeni] = useState(false); const l = useKanalListesi(true, s.trim(), f);
  if (ac) return <KanalAc id={ac} back={() => setAc(null)} />;
  return <Screen title="Kanallar" onRefresh={l.reload} right={<Row gap={0}>{l.data ? <T w={700} k={c.goldL}>{l.canli.toLocaleString('tr-TR')} yayında</T> : null}<Zil /></Row>}>
    <Btn icon="plus" title="Kendi kanalını aç" onPress={() => setYeni(true)} />
    <Field icon="magnifying-glass" placeholder="Kanal, sahip ya da kod ara" value={s} onChangeText={setS} /><Row style={{ flexWrap: 'wrap' }} gap={8}>{F.map(([k, t]) => <Pill key={k} title={t} on={f === k} onPress={() => { l.setData(null); setF(k); }} />)}</Row>
    {l.loading ? <Loading /> : l.error && !l.data ? <Empty icon="warning-circle" title={l.error} action={<Btn small title="Tekrar dene" onPress={l.reload} />} /> : !l.rows.length ? <Empty icon="chats-circle" title={f === 'canli' ? 'Şu an yayında kanal yok' : 'Kanal bulunamadı'} /> : <><Mut>{l.total.toLocaleString('tr-TR')} kanal</Mut>{l.rows.map((k) => <Card key={k.id} gold={canli(k)} onPress={() => setAc(k.id)}><Row gap={12}><Avatar url={k.logo_url} name={k.name} s={48} /><View style={{ flex: 1 }}><T w={700} numberOfLines={1}>{k.name}</T><Mut numberOfLines={1}>{k.owner_name ? `Sahibi ${k.owner_name}` : 'Yönetici kanalı, ana sayfada'}</Mut><Mut s={12} numberOfLines={1}>{k.listeners} dinleyici · bugün {k.mesaj} mesaj</Mut></View><View style={{ alignItems: 'flex-end', gap: 4 }}>{canli(k) ? <Live /> : null}<T s={12} k={k.is_active ? c.mut : c.red}>{durum(k)}</T></View></Row></Card>)}</>}
    {l.daha ? <Btn kind="line" title="Daha fazla göster" onPress={l.daha} /> : null}
    <KanalForm id={null} open={yeni} onClose={() => setYeni(false)} done={async (id) => { setF('hepsi'); setS(''); setAc(id); }} /></Screen>;
}
/** Yayında paylaşılan görsel: uygunsuzsa yönetici yayını kesmeden kaldırır. */
function YayinGorseli({ id }: { id: string }) {
  const toast = useToast(); const l = useLoad(async () => (await db.from('radio_streams').select('gorsel').eq('id', id).maybeSingle()).data?.gorsel as string | null | undefined ?? null, [id]); const { reload } = l; useEffect(() => { const t = setInterval(() => void reload(), 15000); return () => clearInterval(t); }, [reload]); const g = gorselKaynak(l.data); if (!g) return null;
  return <Row gap={12}><Resim src={g} style={{ width: 150, borderRadius: 10 }} /><View style={{ flex: 1, gap: 6, alignItems: 'flex-start' }}><Mut>Dinleyenlerin gördüğü görsel</Mut><Btn small kind="line" icon="x" title="Görseli kaldır" onPress={async () => { await rpc('yayin_durum', { p_stream: id, p_gorsel: '' }); await reload(); toast('Görsel yayından kaldırıldı.'); }} /></View></Row>;
}
function KanalDetay({ k, back, yenile }: { k: KL; back: () => void; yenile: () => Promise<unknown> }) {
  const r = useRadio(); const toast = useToast(); const nav = useNavigation<{ navigate: (n: string) => void }>(); const [uye, setUye] = useState<string | null>(null); const [duz, setDuz] = useState(false); const { me, reload } = useMe(); const dinliyor = r.on && r.current === k.id;
  useEffect(() => () => { if (radio.on()) radio.stop(); }, []);
  if (uye) return <UyeDetay id={uye} back={() => { setUye(null); void yenile(); }} />;
  const yap = (f: () => Promise<unknown>, m: string, cik?: boolean) => { void f().then(async () => { toast(m); if (cik) back(); await yenile(); await Promise.all([refresh(), cik ? reload() : null]); }).catch((e) => toast(hata(e), true)); };
  const calar = k.is_active && (!!k.stream_id || k.yedek);
  const ust = <View style={{ gap: 11, paddingBottom: 12 }}>
    <Card gold={canli(k)} style={{ gap: 8 }}><Between><View style={{ flex: 1 }}><T w={700} s={17}>{durum(k)}</T><Mut>{[canli(k) ? k.title : null, `${k.listeners} dinleyici`, canli(k) && k.started_at ? `${ago(k.started_at)} süredir` : null].filter(Boolean).join(' · ')}</Mut></View>{canli(k) ? <Live /> : null}</Between>{k.description ? <T>{k.description}</T> : null}{k.owner_id ? <Mut>Sahibi {k.owner_name} · kod {k.code}</Mut> : null}
      {canli(k) && k.stream_id ? <YayinGorseli id={k.stream_id} /> : null}{dinliyor ? <Mut>{r.phase === 'caliyor' ? 'Dinliyorsun, dinleyicinin duyduğu ses bu.' : r.phase === 'baglaniyor' ? 'Bağlanıyor' : 'Şu an ses gelmiyor'}</Mut> : null}</Card>
    <Row style={{ flexWrap: 'wrap' }} gap={8}>
      {calar ? <Btn small kind={dinliyor ? 'line' : 'gold'} icon={dinliyor ? 'pause' : 'headphones'} title={dinliyor ? 'Dinlemeyi bırak' : 'Dinle'} onPress={() => { if (dinliyor) return radio.stop(); if (konsol().yayin) return toast('Yayındayken başka kanal dinlenemez.', true); return radio.play(k.id); }} /> : null}
      {k.owner_id ? null : <>{k.is_active ? <Btn small kind={calar ? 'line' : 'gold'} icon="broadcast" title={canli(k) ? 'Yayın masasını aç' : 'Yayına başla'} onPress={() => { setKanal(k.id); nav.navigate('Yayın'); }} /> : null}<Btn small kind="line" icon="pencil-simple" title="Düzenle" onPress={() => setDuz(true)} /></>}
      {canli(k) ? <Btn small kind="red" icon="stop" title="Yayını kes" onPress={() => sor('Yayın kesilsin mi?', k.owner_id ? 'Yayın hemen biter. Kanal açık kalır, sahibi yeniden yayın başlatabilir.' : 'Yayın bütün dinleyiciler için biter.', 'Yayını kes', () => yap(() => rpc('stream_end', { p_stream: k.stream_id }), 'Yayın kesildi.'))} /> : null}
      {k.owner_id ? <><Btn small kind={k.is_active ? 'red' : 'line'} icon={k.is_active ? 'prohibit' : 'check-circle'} title={k.is_active ? 'Kanalı durdur' : 'Kanalı yeniden aç'} onPress={() => sor(k.is_active ? 'Kanal durdurulsun mu?' : 'Kanal açılsın mı?', k.is_active ? 'Yayını kesilir, listeden kalkar, sen açana kadar yayın yapamaz.' : 'Sahibi yeniden yayın yapabilir.', k.is_active ? 'Durdur' : 'Aç', () => yap(() => rpc('staff_kanal', { p_channel: k.id, p_active: !k.is_active }), k.is_active ? 'Kanal durduruldu.' : 'Kanal açıldı.'))} />
        <Btn small kind="line" icon="user" title="Sahibini aç" onPress={() => setUye(k.owner_id)} /></> : null}
      {k.owner_id || (me?.rank ?? 0) >= 4 ? <Btn small kind="line" icon="trash" title="Kanalı sil" onPress={() => sor('Kanal silinsin mi?', k.owner_id ? 'Kanal, sohbeti ve takipçileri silinir. Geri alınamaz. Sahibinin hesabı kalır.' : 'Kanal, sohbeti, istekleri ve yayın programı silinir. Geri alınamaz.', 'Sil', () => yap(() => rpc('staff_kanal_sil', { p_channel: k.id }), 'Kanal silindi.', true))} /> : null}</Row>
    <T w={700} k={c.goldL}>Sohbet</T></View>;
  return <Screen title={k.name} back={back} scroll={false} footer={<NamazVaktiBar />}><Mesajlar kanal={k.id} ust={ust} uyeAc={setUye} yaz={k.is_active} />{k.owner_id ? null : <KanalForm id={k.id} open={duz} onClose={() => setDuz(false)} done={yenile} />}</Screen>;
}
