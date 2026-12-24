import React, { useEffect, useRef, useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';
import { db, hata, q, rpc } from '../shared/api';
import { KIND, useChat, type Msg } from '../shared/chat';
import { useLoad } from '../shared/useLoad';
import { ago, Between, Btn, c, Card, Empty, Field, Icon, IconBtn, Loading, Mut, Pill, Row, Screen, Sheet, T, useToast } from '../shared/ui';
import { Zil } from './Bildirimler';
import { useMe } from './ctx';
import { useKanalListesi } from './Kanallar';
import { UyeDetay } from './Uyeler';
import { useKanal } from './Yayin';
type Dua = { id: string; category: string; body: string; author_name: string; admins_only: boolean; allow_on_air: boolean; status: string; on_wall: boolean; created_at: string };
const KATE: Record<string, string> = { kendim: 'Kendisi için', ailem: 'Ailesi için', hasta: 'Hasta için', vefat: 'Vefat eden için', diger: 'Diğer' };
export function DuaYonetim({ back }: { back?: () => void }) {
  const [s, setS] = useState('new'); const { ch } = useKanal(); const { me } = useMe(); const toast = useToast(); const l = useLoad(() => rpc<Dua[]>('staff_duas', { p_status: s }), [s]);
  const { reload } = l; useEffect(() => { const t = setInterval(() => void reload(), 20000); return () => clearInterval(t); }, [reload]);
  const act = async (d: Dua, a: string, m: string) => { await rpc('staff_dua_action', { p_id: d.id, p_action: a, p_channel: ch?.name ?? null }); await l.reload(); toast(m); };
  return <Screen title="Dua istekleri" back={back} right={back ? undefined : <Zil />} onRefresh={l.reload}><Row style={{ flexWrap: 'wrap' }} gap={7}>{[['new', 'Bekleyen'], ['read', 'Okunan'], ['archived', 'Arşiv'], ['rejected', 'Reddedilen']].map(([a, b]) => <Pill key={a} title={b} on={s === a} onPress={() => { l.setData(null); setS(a); }} />)}</Row>
    {l.loading ? <Loading /> : !l.data?.length ? <Empty icon="hands-praying" title={l.error ?? 'Burada dua isteği yok'} /> : l.data.map((d) => <Card key={d.id} gold={d.allow_on_air && s === 'new'}><Between><T w={700}>{d.author_name}</T><Mut>{KATE[d.category]} · {ago(d.created_at)}</Mut></Between><T s={17} style={{ marginVertical: 9 }}>{d.body}</T>
      <Mut>{d.allow_on_air ? 'Yayında okunabilir' : 'Yayında okunmasın'} · {d.admins_only ? 'Yalnızca ekip görsün' : d.on_wall ? "Dua Duvarı'nda" : "Dua Duvarı'nda paylaşılabilir"}</Mut>
      <Row style={{ flexWrap: 'wrap', marginTop: 10 }} gap={7}>{s === 'new' ? <>{d.allow_on_air && (me?.rank ?? 0) >= 2 ? <Btn small icon="broadcast" title="Yayında okudum" onPress={() => act(d, 'read', 'Okundu. İsteyen kişiye bildirim gitti.')} /> : null}{!d.admins_only && !d.on_wall ? <Btn small kind="line" title="Duvarda yayımla" onPress={() => act(d, 'wall', "Dua Duvarı'nda yayımlandı.")} /> : null}<Btn small kind="line" title="Arşivle" onPress={() => act(d, 'archive', 'Arşivlendi.')} /><Btn small kind="text" title="Reddet" onPress={() => act(d, 'reject', 'Reddedildi.')} /></> : <Btn small kind="line" title="Bekleyene al" onPress={() => act(d, 'restore', 'Bekleyenlere alındı.')} />}{d.on_wall ? <Btn small kind="line" title="Duvardan kaldır" onPress={() => act(d, 'unwall', 'Duvardan kaldırıldı.')} /> : null}</Row></Card>)}</Screen>;
}
/** Kanal adları; listede olmayan kanalın adı ilk mesajında sunucudan alınır. */
function useAdlar(l: { id: string; name: string }[]) {
  const [ek, setEk] = useState<Record<string, string>>({}); const adlar: Record<string, string> = { ...ek, ...Object.fromEntries(l.map((x) => [x.id, x.name])) }; const istenen = useRef(new Set<string>());
  return { adlar, eksik: (ids: string[]) => { const y = [...new Set(ids)].filter((x) => !adlar[x] && !istenen.current.has(x)).slice(0, 60); if (!y.length) return; y.forEach((x) => istenen.current.add(x)); void q<{ id: string; name: string }[]>(db.from('radio_channels').select('id,name').in('id', y)).then((r) => setEk((o) => ({ ...o, ...Object.fromEntries(r.map((x) => [x.id, x.name])) }))).catch(() => {}); } };
}
/** Mesaj akışı ve mesaj işlemleri. kanal: tek kanal, liste ya da '*' (bütün kanallar). */
export function Mesajlar({ kanal, adlar, ust, uyeAc, yaz }: { kanal: string | string[]; adlar?: ReturnType<typeof useAdlar>; ust?: React.ReactElement; uyeAc?: (id: string) => void; yaz?: boolean }) {
  const chat = useChat(kanal); const toast = useToast(); const [m, setM] = useState<Msg | null>(null); const [t, setT] = useState(''); useEffect(() => { adlar?.eksik(chat.msgs.map((x) => x.channel_id)); }); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (a: string, x: string, mins?: number) => { await rpc('radio_moderate', { p_message: m!.id, p_action: a, ...(mins ? { p_minutes: mins } : {}) }); setM(null); toast(x); };
  const gonder = () => { const b = t.trim(); if (!b || typeof kanal !== 'string') return; setT(''); rpc('radio_send', { p_channel: kanal, p_body: b }).catch((e) => { setT(b); toast(hata(e), true); }); };
  return <><FlatList style={{ flex: 1 }} data={chat.msgs} keyExtractor={(x) => String(x.id)} ListHeaderComponent={ust} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 20 }} ListEmptyComponent={<Empty icon="chats-circle" title={chat.error ? 'Sohbet yüklenemedi' : 'Henüz mesaj yok'} />} renderItem={({ item: x }) => <Row style={{ minHeight: 54, borderBottomWidth: 1, borderColor: '#1f2e55', backgroundColor: x.kind === 'soru' ? '#17305a' : 'transparent', paddingHorizontal: 6, borderRadius: 8 }}><View style={{ flex: 1, paddingVertical: 6 }}><T><T w={700} k={c.goldL}>{x.author_name} </T>{KIND[x.kind] ? <T k="#8fd0e0" s={13}>{KIND[x.kind]}: </T> : null}{x.body}</T><Mut s={12}>{adlar?.adlar[x.channel_id] ? `${adlar.adlar[x.channel_id]} · ` : ''}{ago(x.created_at)}</Mut></View>{x.on_air ? <Icon n="broadcast" s={18} k={c.gold} /> : null}<IconBtn n="dots-three-vertical" s={19} label="İşlemler" onPress={() => setM(x)} /></Row>} />
    {yaz ? <Row gap={4} style={{ paddingVertical: 8 }}><Field style={{ flex: 1 }} placeholder="Kanala yaz" value={t} onChangeText={setT} maxLength={500} onSubmitEditing={gonder} returnKeyType="send" /><IconBtn n="paper-plane-right" label="Gönder" onPress={gonder} /></Row> : null}
    <Sheet open={!!m} onClose={() => setM(null)} title={m?.author_name ?? ''}><T s={17}>{m?.body}</T><Btn kind="line" icon="trash" title="Mesajı sil" onPress={() => act('delete', 'Mesaj silindi.')} /><Btn kind="line" icon="speaker-simple-slash" title="1 saat sustur" onPress={() => act('mute', 'Bir saat susturuldu.', 60)} /><Btn kind="line" icon="speaker-simple-slash" title="1 hafta sustur" onPress={() => act('mute', 'Bir hafta susturuldu.', 10080)} />{uyeAc && m?.user_id ? <Btn kind="line" icon="user" title="Üyeyi aç: engelle ya da sil" onPress={() => { const u = m.user_id!; setM(null); uyeAc(u); }} /> : null}<Btn kind="line" icon="broadcast" title="Yayında okundu işaretle" onPress={() => act('on_air', 'Mesaj işaretlendi.')} /></Sheet></>;
}
export function SohbetYonetim() {
  const { list } = useKanal(); const { me } = useMe(); const tam = (me?.rank ?? 0) >= 3; const hep = useKanalListesi(tam); const [sel, setSel] = useState<string | null>(null); const [uye, setUye] = useState<string | null>(null);
  const chans: { id: string; name: string }[] = tam ? [...hep.rows].sort((a, b) => b.mesaj - a.mesaj) : list; const adlar = useAdlar(chans);
  if (uye) return <UyeDetay id={uye} back={() => setUye(null)} />;
  return <Screen title="Sohbet" scroll={false} right={<Zil />}><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18, flexGrow: 0, marginBottom: 8 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}><Pill title="Tüm kanallar" on={!sel} onPress={() => setSel(null)} />{chans.slice(0, 40).map((x) => <Pill key={x.id} title={x.name} on={sel === x.id} onPress={() => setSel(x.id)} />)}</ScrollView>
    <Mesajlar key={sel ?? 'hepsi'} kanal={sel ?? (tam ? '*' : chans.map((x) => x.id))} adlar={sel ? undefined : adlar} uyeAc={tam ? setUye : undefined} yaz={!!sel} /></Screen>;
}
type Rap = { id: number; target_type: string; excerpt: string | null; reason: string; status: string; created_at: string };
const TUR: Record<string, string> = { radio_message: 'Sohbet mesajı', dua_post: 'Dua', dua_comment: 'Destek mesajı', channel: 'Sohbet kanalı', profile: 'Profil' };
export function Sikayetler({ back }: { back: () => void }) {
  const toast = useToast(); const l = useLoad(() => q<Rap[]>(db.from('reports').select('*').eq('status', 'open').order('id', { ascending: false }).limit(100)));
  const f = (id: number, rm: boolean) => rpc('report_resolve', { p_id: id, p_remove: rm }).then(l.reload).then(() => toast(rm ? 'İçerik kaldırıldı.' : 'Şikâyet kapatıldı.')).catch((e) => toast(hata(e), true));
  return <Screen title="Şikâyetler" back={back} onRefresh={l.reload}>{l.loading ? <Loading /> : !l.data?.length ? <Empty icon="flag" title={l.error ?? 'Açık şikâyet yok'} /> : l.data.map((x) => <Card key={x.id}><Between><T w={700}>{x.reason}</T><Mut>{TUR[x.target_type]} · {ago(x.created_at)}</Mut></Between><T style={{ marginVertical: 8 }}>{x.excerpt ?? 'İçerik artık yok'}</T><Row gap={8}><Btn small kind="red" title="İçeriği kaldır" onPress={() => f(x.id, true)} /><Btn small kind="line" title="Sorun yok" onPress={() => f(x.id, false)} /></Row></Card>)}</Screen>;
}
