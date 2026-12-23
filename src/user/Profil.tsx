import type { RouteProp } from '@react-navigation/native';
import { useRoute } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { db, hata, q, rpc } from '../shared/api';
import { useAuth } from '../shared/auth';
import { Avatar, pickImage } from '../shared/avatar';
import type { IconName } from '../shared/icons';
import { checkUpdate, enableNotifications, myVersion } from '../shared/update';
import { useLoad } from '../shared/useLoad';
import { ago, Btn, c, Card, Empty, Field, Icon, Loading, Mut, Row, Screen, T, Toggle, useToast } from '../shared/ui';
import { CitySheet, VakitKart } from './AnaSayfa';
import { METIN } from '../shared/metinler';
import { useNav, type Routes } from './nav';
import { Note, sor } from './parts';
import { setPref, usePrefs } from './store';
import { cityOf, hicri, kible } from './vakit';

const Satir = ({ n, t, on, sub }: { n: IconName; t: string; sub?: string; on: () => void }) => <Pressable accessibilityRole="button" onPress={on} style={{ flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 52 }}><Icon n={n} k={c.gold} /><View style={{ flex: 1 }}><T w={600}>{t}</T>{sub ? <Mut>{sub}</Mut> : null}</View><Icon n="caret-right" s={16} k="#5a6a90" /></Pressable>;
export function ProfilScreen() {
  const a = useAuth(); const nav = useNav(); const toast = useToast(); const p = usePrefs(); const [city, setCity] = useState(false);
  return <Screen title="Profil">
    {a.session ? <Card gold><Row gap={14}><Avatar url={a.profile?.avatar_url} name={a.profile?.display_name ?? '?'} s={62} /><View style={{ flex: 1 }}><T w={700} s={18}>{a.profile?.display_name ?? ''}</T><Mut>{a.profile?.username ? '@' + a.profile.username : a.session.user.email}</Mut></View><Btn small kind="line" title="Düzenle" onPress={() => nav.navigate('Hesap')} /></Row></Card> :
      <Card gold style={{ gap: 11 }}><T w={700} s={18}>Misafir olarak kullanıyorsun</T><Mut>Üye olunca sohbete yazabilir, dua ve ilahi isteyebilir, ilerlemeni kaybetmezsin.</Mut><Btn title="Üye ol veya giriş yap" onPress={() => nav.navigate('Giris')} /></Card>}
    <Card style={{ paddingVertical: 4 }}>{a.session ? <><Satir n="broadcast" t="Kanalım" on={() => nav.navigate('Sohbet')} /><Satir n="hands-praying" t="Dualarım" on={() => nav.navigate('Dualarim')} /><Satir n="bell" t="Bildirimler" on={() => nav.navigate('Bildirimler')} /></> : null}
      <Satir n="map-pin" t="Şehir" sub={p.city} on={() => setCity(true)} /><Satir n="calendar-dots" t="Yayın akışı" on={() => nav.navigate('Akis')} />
      <Satir n="megaphone" t="Telefon bildirimlerini aç" sub="Yeni sürüm ve dua bildirimi" on={() => { void enableNotifications().then((ok) => toast(ok ? 'Bildirimler açık.' : 'Bildirim izni verilmedi. Telefon ayarlarından açabilirsin.', !ok)); }} />
      <Satir n="download-simple" t="Güncellemeleri denetle" sub={`Sürüm ${myVersion()}`} on={() => { checkUpdate().then((u) => toast(u ? `Yeni sürüm hazır: ${u.version}. Uygulamayı kapatıp açınca kurabilirsin.` : 'En güncel sürümü kullanıyorsun.')).catch((e) => toast(hata(e), true)); }} /></Card>
    <Card><Toggle title="Hareketleri azalt" sub="Eski telefonlarda daha akıcı çalışır." value={p.lite} onChange={(v) => setPref({ lite: v })} /></Card>
    <Card style={{ paddingVertical: 4 }}><Satir n="shield-check" t="Topluluk kuralları" on={() => nav.navigate('Metin', { doc: 'kurallar' })} /><Satir n="lock-simple" t="Gizlilik politikası" on={() => nav.navigate('Metin', { doc: 'gizlilik' })} /><Satir n="info" t="Kullanım koşulları" on={() => nav.navigate('Metin', { doc: 'kosullar' })} /></Card>
    {a.session ? <Btn kind="line" icon="sign-out" title="Çıkış yap" onPress={a.signOut} /> : null}
    <CitySheet open={city} onClose={() => setCity(false)} /></Screen>;
}
export function HesapScreen() {
  const a = useAuth(); const nav = useNav(); const toast = useToast(); const [n, setN] = useState(a.profile?.display_name ?? ''); const [u, setU] = useState(a.profile?.username ?? ''); const [b, setB] = useState(a.profile?.bio ?? ''); const id = a.session?.user.id;
  if (!id) return <Screen title="Hesap" back={nav.goBack}><Empty icon="user" title="Giriş yapmalısın" /></Screen>;
  const save = async (x: object) => { await q(db.from('profiles').update({ ...x, updated_at: new Date().toISOString() }).eq('id', id)); await a.reload(); toast('Kaydedildi.'); };
  return <Screen title="Hesap" back={nav.goBack}><View style={{ alignItems: 'center', gap: 10 }}><Avatar url={a.profile?.avatar_url} name={n} s={96} /><Btn small kind="line" icon="image" title="Fotoğraf seç" onPress={async () => { const url = await pickImage('avatars', id); if (url) await save({ avatar_url: url }); }} /></View>
    <Mut>Adın</Mut><Field value={n} onChangeText={setN} maxLength={40} placeholder="Adın" /><Mut>Kullanıcı adı</Mut><Field value={u} onChangeText={(x) => setU(x.toLowerCase())} autoCapitalize="none" maxLength={24} placeholder="Kullanıcı adı" /><Mut>Hakkında</Mut><Field multiline value={b} onChangeText={setB} maxLength={300} placeholder="Hakkında" />
    <Btn title="Kaydet" onPress={() => save({ display_name: n.trim(), username: u.trim() || null, bio: b.trim() || null })} />
    <Btn kind="red" icon="trash" title="Hesabımı sil" style={{ marginTop: 24 }} onPress={() => sor('Hesabın tamamen silinsin mi?', 'Profilin, kanalın, mesajların ve dua isteklerin kalıcı olarak silinir. Geri alınamaz.', 'Hesabımı sil', () => { void (async () => { try { const f = await db.storage.from('avatars').list(id); if (f.data?.length) await db.storage.from('avatars').remove(f.data.map((x) => `${id}/${x.name}`)); const g = await db.storage.from('radio-library').list(id, { limit: 200 }); if (g.data?.length) await db.storage.from('radio-library').remove(g.data.map((x) => `${id}/${x.name}`)); await rpc('delete_my_account'); await a.signOut(); nav.navigate('Sekmeler'); toast('Hesabın silindi.'); } catch (e) { toast(hata(e), true); } })(); })} /></Screen>;
}
export function MetinScreen() { const nav = useNav(); const { doc } = useRoute<RouteProp<Routes, 'Metin'>>().params; const [t, b] = METIN[doc]; return <Screen title={t} back={nav.goBack}>{b.split('\n\n').map((x) => <T key={x}>{x}</T>)}</Screen>; }
export function NamazScreen() {
  const nav = useNav(); const p = usePrefs(); const [s, setS] = useState(false); const city = cityOf(p.city); const k = kible(city);
  return <Screen title="Namaz vakitleri" back={nav.goBack}><Mut>{[new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), hicri()].filter(Boolean).join(' · ')}</Mut><VakitKart /><Btn kind="line" icon="map-pin" title="Şehir değiştir" onPress={() => setS(true)} />
    <Card style={{ alignItems: 'center', gap: 8, padding: 20 }}><T w={700}>Kıble açısı</T><View style={{ transform: [{ rotate: `${k}deg` }] }}><Icon n="compass" s={64} k={c.gold} /></View><T w={700} s={26} k={c.goldL}>{k}°</T><Mut style={{ textAlign: 'center' }}>Kuzeyden saat yönünde {k} derece. Pusulanı bu dereceye getir.</Mut></Card>
    <Note>Vakitler Türkiye hesaplama yöntemiyle bulunur; resmî Diyanet takviminden birkaç dakika farklı olabilir.</Note><CitySheet open={s} onClose={() => setS(false)} /></Screen>;
}
const ZIKIR = ['Sübhânallah', 'Elhamdülillah', 'Allahu ekber'];
export function TesbihScreen() {
  const nav = useNav(); const p = usePrefs(); const n = p.tesbih; const i = Math.min(2, Math.floor(n / 33)); const done = n >= 99;
  return <Screen title="Tesbihat" back={nav.goBack}><View style={{ alignItems: 'center', gap: 16, paddingTop: 12 }}><T w={700} s={24} k={c.goldL}>{done ? 'Tesbihat tamamlandı' : ZIKIR[i]}</T>
    <Pressable accessibilityRole="button" accessibilityLabel={`Say, şu an ${n}`} onPress={() => setPref({ tesbih: done ? 0 : n + 1 })} style={({ pressed }) => ({ width: 230, height: 230, borderRadius: 115, borderWidth: 5, borderColor: c.gold, backgroundColor: pressed ? '#1d3266' : '#122450', alignItems: 'center', justifyContent: 'center' })}><T w={700} s={64}>{done ? 99 : n % 33}</T><Mut>{done ? 'Yeniden başla' : `33 üzerinden`}</Mut></Pressable>
    <Mut>Toplam {n} / 99</Mut><Btn small kind="text" icon="arrow-clockwise" title="Sıfırla" onPress={() => setPref({ tesbih: 0 })} /></View></Screen>;
}
type Bil = { id: number; title: string; body: string | null; read_at: string | null; created_at: string };
export function BildirimlerScreen() {
  const nav = useNav(); const l = useLoad(() => q<Bil[]>(db.from('notifications').select('id,title,body,read_at,created_at').order('id', { ascending: false }).limit(60)));
  const has = l.data?.some((x) => !x.read_at); useEffect(() => { if (has) void db.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null).then(() => {}); }, [has]);
  return <Screen title="Bildirimler" back={nav.goBack} onRefresh={l.reload}>{l.loading ? <Loading /> : !l.data?.length ? <Empty icon="bell" title={l.error ?? 'Henüz bildirimin yok'} /> : l.data.map((x) => <Card key={x.id} gold={!x.read_at}><T w={700}>{x.title}</T>{x.body ? <T>{x.body}</T> : null}<Mut>{ago(x.created_at)}</Mut></Card>)}</Screen>;
}
