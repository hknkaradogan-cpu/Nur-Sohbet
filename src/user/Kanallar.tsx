import type { RouteProp } from '@react-navigation/native';
import { useIsFocused, useRoute } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import { Share, View } from 'react-native';
import { hata, rpc } from '../shared/api';
import { useAuth } from '../shared/auth';
import { Avatar, pickImage } from '../shared/avatar';
import { channelOf, onAir, radio, refresh, setBakilan, useRadio } from '../shared/radio';
import { sor } from '../shared/sor';
import { enableNotifications } from '../shared/update';
import { NamazVaktiBar } from '../shared/Reklam';
import { useLoad } from '../shared/useLoad';
import { Between, Btn, c, Card, Empty, Field, Icon, IconBtn, Live, Loading, Mut, Row, Screen, Sheet, T, useToast } from '../shared/ui';
import { ArsivScreen } from '../shared/yayin/Arsiv';
import { useDurum } from '../shared/studyo/parcalar';
import { Masa, useCaster } from '../shared/yayin/Masa';
import { useNav, type Routes } from './nav';
import { Note, useMember } from './parts';
import { Dinle } from './Radyo';

export type Kanal = { id: string; code: string; name: string; description: string | null; logo_url: string | null; owner_id: string; owner_name: string; listeners: number; live: boolean; title: string | null; followers: number; followed: boolean };
type Benim = { id: string; code: string; name: string; description: string | null; logo_url: string | null; is_active: boolean; followers: number };
export const useKanallar = (s = '') => useLoad(() => rpc<Kanal[]>('kanallar', { p_search: s }), [s]);
export const KanalKart = ({ k }: { k: Kanal }) => { const nav = useNav(); return <Card gold={k.live} onPress={() => nav.navigate('Kanal', { id: k.id })}><Row gap={13}><Avatar url={k.logo_url} name={k.name} s={50} /><View style={{ flex: 1 }}><T w={700} numberOfLines={1}>{k.name}</T><Mut numberOfLines={1}>{k.live && k.title ? k.title : k.description || k.owner_name}</Mut><Mut s={12}>{k.live ? `${k.listeners} dinleyici` : `${k.followers} takipçi`} · {k.owner_name}</Mut></View>{k.live ? <Live /> : null}</Row></Card>; };

function KanalForm({ open, onClose, k, done }: { open: boolean; onClose: () => void; k: Benim | null; done: () => Promise<unknown> }) {
  const toast = useToast(); const uid = useAuth().session?.user.id; const [n, setN] = useState(''); const [d, setD] = useState(''); const [logo, setLogo] = useState<string | null>(null);
  useEffect(() => { if (open) { setN(k?.name ?? ''); setD(k?.description ?? ''); setLogo(k?.logo_url ?? null); } }, [open, k]);
  return <Sheet open={open} onClose={onClose} title={k ? 'Kanalını düzenle' : 'Kanalını kur'}><Row gap={14}><Avatar url={logo} name={n || '?'} s={64} /><Btn small kind="line" icon="image" title="Kanal resmi seç" onPress={async () => { const u = await pickImage('avatars', uid!); if (u) setLogo(u); }} /></Row>
    <Field placeholder="Kanal adı" value={n} onChangeText={setN} maxLength={40} /><Field multiline placeholder="Kanalın ne hakkında?" value={d} onChangeText={setD} maxLength={300} />
    <Btn title={k ? 'Kaydet' : 'Kanalı kur'} onPress={async () => { if (n.trim().length < 2) return toast('Kanalına bir ad ver.', true); await rpc('kanal_kaydet', { p_name: n, p_description: d, p_logo: logo }); await done(); await refresh(); onClose(); toast(k ? 'Kanalın güncellendi.' : 'Kanalın hazır. Şimdi yayına başlayabilirsin.'); }} />
    {k ? <Btn kind="text" icon="trash" title="Kanalı sil" onPress={() => sor('Kanalın silinsin mi?', 'Takipçilerin ve sohbetin de silinir. Geri alınamaz.', 'Sil', () => { void rpc('kanal_sil').then(done).then(onClose).then(refresh).catch((e) => toast(hata(e), true)); })} /> : <Note>Kanalını herkes dinleyebilir. Topluluk kurallarına uymayan kanallar kapatılır.</Note>}</Sheet>;
}
export function SohbetScreen() {
  const nav = useNav(); const member = useMember(); const { session } = useAuth(); const uid = session?.user.id; const [s, setS] = useState(''); const [form, setForm] = useState(false); const focus = useIsFocused(); const eski = useCaster().on; const studyo = useDurum(); const yayinda = eski || !!studyo.yayin;
  const l = useKanallar(s.trim()); const b = useLoad(async () => (uid ? await rpc<Benim | null>('kanalim') : null), [uid]); const { reload } = l;
  useEffect(() => { if (!focus) return; void reload(); const t = setInterval(() => void reload(), 20000); return () => clearInterval(t); }, [focus, reload]);
  const [ek, setEk] = useState<Kanal[]>([]); useEffect(() => setEk([]), [s]); const hepsi = [...(l.data ?? []), ...ek.filter((x) => !l.data?.some((y) => y.id === x.id))];
  const my = b.data; const list = hepsi.filter((x) => x.owner_id !== uid); const canli = list.filter((x) => x.live), kapali = list.filter((x) => !x.live); const dahaVar = (l.data?.length ?? 0) >= 100 && ek.length % 100 === 0;
  return <Screen title="Sohbet kanalları" onRefresh={() => Promise.all([l.reload(), b.reload()])}>
    {my ? <Card gold style={{ gap: 11 }}><Row gap={13}><Avatar url={my.logo_url} name={my.name} s={54} /><View style={{ flex: 1 }}><T w={700} s={17}>{my.name}</T><Mut>{my.is_active ? `Kanal kodu ${my.code} · ${my.followers} takipçi` : 'Kanalın yönetim tarafından durduruldu.'}</Mut></View><IconBtn n="pencil-simple" label="Kanalı düzenle" onPress={() => setForm(true)} /></Row>
      {my.is_active ? <><Btn icon="broadcast" title={yayinda ? 'Yayın masasına dön' : 'Yayın yap'} onPress={() => nav.navigate('Masa', { id: my.id })} /><Row gap={8}><Btn small kind="line" icon="chats-circle" title="Kanalıma gir" style={{ flex: 1 }} onPress={() => nav.navigate('Kanal', { id: my.id })} /><Btn small kind="line" icon="paper-plane-right" title="Davet et" style={{ flex: 1 }} onPress={() => void paylas(my.name, my.code)} /></Row></> : null}</Card> :
      <Card gold style={{ gap: 9 }}><T w={700} s={17}>Kendi kanalını kur</T><Mut>Mikrofonla konuş, telefonundan ilahi ya da Kur'an çal. İsteyen herkes kanalına girip seni dinler.</Mut><Btn icon="plus" title="Kanalımı kur" onPress={() => member('Kendi kanalını kurmak için üye ol.', () => setForm(true))} /></Card>}
    <Field icon="magnifying-glass" placeholder="Kanal adı ya da kodu ara" value={s} onChangeText={setS} />
    {l.loading ? <Loading /> : !list.length ? <Empty icon="chats-circle" title={l.error ?? (s ? 'Kanal bulunamadı' : 'Henüz başka kanal yok')} sub={l.error || s ? undefined : 'İlk kanallardan birini sen kur.'} /> : <>{canli.length ? <><T w={700} k={c.goldL}>Şu an yayında, {canli.length} kanal</T>{canli.map((k) => <KanalKart key={k.id} k={k} />)}</> : null}{kapali.length ? <><T w={700} k={c.mut}>Diğer kanallar</T>{kapali.map((k) => <KanalKart key={k.id} k={k} />)}</> : null}
      {dahaVar ? <Btn kind="line" title="Daha fazla kanal" onPress={async () => { const x = await rpc<Kanal[]>('kanallar', { p_search: s.trim(), p_offset: (l.data?.length ?? 0) + ek.length }); setEk((o) => [...o, ...x]); }} /> : null}</>}
    <KanalForm open={form} onClose={() => setForm(false)} k={my ?? null} done={() => Promise.all([b.reload(), l.reload()])} /></Screen>;
}
const paylas = (ad: string, kod: string) => Share.share({ message: `Nur Dini Sohbet uygulamasında “${ad}” kanalıma gel. Sohbet bölümünde bu kodu ara: ${kod}` }).catch(() => {});
export function KanalScreen() {
  const nav = useNav(); const { id } = useRoute<RouteProp<Routes, 'Kanal'>>().params; const r = useRadio(); const uid = useAuth().session?.user.id; const member = useMember(); const toast = useToast(); const eski = useCaster().on; const studyo = useDurum(); const yayinda = eski || !!studyo.yayin; const [yok, setYok] = useState(false); const [f, setF] = useState<boolean | null>(null);
  useEffect(() => { setBakilan(id); if (yayinda) radio.select(id); else void radio.play(id); const t = setTimeout(() => setYok(true), 6000); return () => { clearTimeout(t); setBakilan(null); if (radio.on() && radio.current() === id && !onAir(channelOf(id))) radio.stop(); void refresh(); }; }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const ch = channelOf(id, r); const takip = f ?? ch?.followed ?? false;
  if (!ch) return <Screen title="Kanal" back={nav.goBack}>{yok ? <Empty icon="chats-circle" title="Kanala ulaşılamadı" sub="Kapatılmış olabilir." /> : <Loading />}</Screen>;
  const benim = ch.owner_id === uid;
  return <Dinle ch={ch} baslik={ch.name} back={nav.goBack} alt={<NamazVaktiBar />} right={benim ? <Btn small icon="broadcast" title="Yayın yap" style={{ marginRight: 10 }} onPress={() => nav.navigate('Masa', { id })} /> : <Btn small kind={takip ? 'line' : 'gold'} title={takip ? 'Takipte' : 'Takip et'} style={{ marginRight: 10 }} onPress={() => member('Kanalı takip etmek için üye ol.', () => { rpc<boolean>('kanal_takip', { p_channel: id }).then((x) => { setF(x); toast(x ? 'Yayına başlayınca haberin olacak.' : 'Takipten çıktın.'); if (x) void enableNotifications(); }).catch((e) => toast(hata(e), true)); })} />}
    ust={<View style={{ gap: 4 }}><Between><Mut style={{ flex: 1 }}>{ch.owner_name}</Mut><Btn small kind="text" title={`Kod ${ch.code}, paylaş`} onPress={() => void paylas(ch.name, ch.code ?? '')} /></Between>{ch.description ? <T>{ch.description}</T> : null}{!onAir(ch) && benim ? <Card gold><Row><Icon n="broadcast" k={c.gold} /><T style={{ flex: 1 }}>Kanalın kapalı. “Yayın yap” ile başla.</T></Row></Card> : null}</View>} />;
}
export function MasaScreen() {
  const nav = useNav(); const { id } = useRoute<RouteProp<Routes, 'Masa'>>().params; const r = useRadio(); useEffect(() => { radio.select(id); void refresh(); }, [id]);
  const ch = channelOf(id, r); return ch ? <Masa ch={ch} staff={false} back={nav.goBack} arsivAc={() => nav.navigate('Dosyalarim')} profil={() => nav.navigate('Hesap')} /> : <Screen title="Yayın masası" back={nav.goBack}><Loading /></Screen>;
}
export const DosyalarimScreen = () => { const nav = useNav(); return <ArsivScreen back={nav.goBack} />; };
