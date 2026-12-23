import React, { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { db, q } from '../shared/api';
import { useAuth } from '../shared/auth';
import type { IconName } from '../shared/icons';
import { useLoad, useTick } from '../shared/useLoad';
import { Ar, Between, c, Card, H, Icon, IconBtn, Mut, Row, Screen, Sheet, T, Pill } from '../shared/ui';
import { KanalKart, useKanallar } from './Kanallar';
import { useNav } from './nav';
import { DuaForm, RadioCard, useMember } from './parts';
import { setPref, usePrefs } from './store';
import { CITIES, cityOf, hicri, saat, sonraki, vakitler } from './vakit';

type Gunluk = { id: number; kind: 'ayet' | 'hadis' | 'dua'; arabic: string | null; body: string; source: string; show_on: string | null };
const gun = () => Math.floor((Date.now() + 3 * 3600e3) / 864e5);
const sec = (a: Gunluk[], k: string) => { const l = a.filter((x) => x.kind === k); const t = new Date().toISOString().slice(0, 10); return l.find((x) => x.show_on === t) ?? l.filter((x) => !x.show_on)[gun() % Math.max(1, l.filter((x) => !x.show_on).length)]; };
export function VakitKart({ onPress }: { onPress?: () => void }) {
  useTick(20000); const p = usePrefs(); const city = cityOf(p.city); const now = new Date(); const n = sonraki(city, now); const dk = Math.max(0, Math.round((n.at.getTime() - now.getTime()) / 60000));
  return <Card onPress={onPress}><Row><Icon n="map-pin" k={c.gold} s={18} /><T w={700}>{city.n}</T><Mut style={{ flex: 1, textAlign: 'right' }}>{n.ad} vaktine {dk >= 60 ? `${Math.floor(dk / 60)} sa ` : ''}{dk % 60} dk</Mut></Row>
    <Between style={{ marginTop: 11, borderTopWidth: 1, borderColor: c.line, paddingTop: 10, gap: 2 }}>{vakitler(city, now).map((v) => <View key={v.ad} style={{ alignItems: 'center' }}><T s={12} k={v.ad === n.ad ? c.goldL : c.mut}>{v.ad}</T><T w={700} k={v.ad === n.ad ? c.goldL : c.text}>{saat(v.at)}</T></View>)}</Between></Card>;
}
export function CitySheet({ open, onClose }: { open: boolean; onClose: () => void }) { const p = usePrefs(); return <Sheet open={open} onClose={onClose} title="Şehir seç"><Row style={{ flexWrap: 'wrap' }} gap={8}>{CITIES.map((x) => <Pill key={x.n} title={x.n} on={p.city === x.n} onPress={() => { setPref({ city: x.n }); onClose(); }} />)}</Row></Sheet>; }
const Kisa = ({ n, t, on }: { n: IconName; t: string; on: () => void }) => <Pressable accessibilityRole="button" accessibilityLabel={t} onPress={on} style={{ alignItems: 'center', gap: 6, flex: 1 }}><View style={{ width: 54, height: 54, borderRadius: 27, borderWidth: 1, borderColor: '#c79c48', backgroundColor: '#13234a', alignItems: 'center', justifyContent: 'center' }}><Icon n={n} k={c.goldL} s={26} /></View><T s={12}>{t}</T></Pressable>;
export function AnaSayfa() {
  const nav = useNav(); const { session } = useAuth(); const member = useMember(); const [dua, setDua] = useState(false);
  const d = useLoad(() => q<Gunluk[]>(db.from('daily_content').select('id,kind,arabic,body,source,show_on')));
  const home = useLoad(() => q<{ value: { duyuru: string; bolumler: string[] } } | null>(db.from('app_settings').select('value').eq('key', 'home').maybeSingle()));
  const wall = useLoad(() => q<{ id: string; author_name: string; body: string; amin_count: number }[]>(db.from('dua_wall_posts').select('id,author_name,body,amin_count').order('created_at', { ascending: false }).limit(3)));
  const kan = useKanallar(); const canli = (kan.data ?? []).filter((k) => k.live).slice(0, 3);
  const b = home.data?.value?.bolumler ?? ['vakit', 'radyo', 'kisayol', 'ayet', 'hadis', 'dua', 'duvar'];
  const gk = (k: string, t: string) => { const x = d.data && sec(d.data, k); return x ? <Card key={k} gold={k === 'ayet'}><T w={700} s={13} k={c.goldL}>{t}</T>{x.arabic ? <Ar s={23}>{x.arabic}</Ar> : null}<T style={{ marginTop: 6 }}>{x.body}</T><Mut style={{ marginTop: 6 }}>{x.source}</Mut></Card> : null; };
  const part: Record<string, () => React.ReactNode> = {
    vakit: () => <VakitKart key="v" onPress={() => nav.navigate('Namaz')} />, radyo: () => <React.Fragment key="r"><RadioCard />{canli.length ? <><H s={16}>Yayındaki kanallar</H>{canli.map((k) => <KanalKart key={k.id} k={k} />)}</> : null}</React.Fragment>,
    kisayol: () => <View key="k" style={{ gap: 12, marginVertical: 3 }}><Row gap={4} style={{ alignItems: 'flex-start' }}><Kisa n="headphones" t="Kur'an Dinle" on={() => nav.navigate("Kur'an")} /><Kisa n="graduation-cap" t="Kur'an Öğren" on={() => nav.navigate('Öğren')} /><Kisa n="chats-circle" t="Sohbet" on={() => nav.navigate('Sohbet')} /><Kisa n="hands-praying" t="Dua iste" on={() => member('Dua isteği göndermek için üye ol.', () => setDua(true))} /></Row>
      <Row gap={4} style={{ alignItems: 'flex-start' }}><Kisa n="book-open-text" t="Kur'an Oku" on={() => nav.navigate('Sureler')} /><Kisa n="star" t="Dua Duvarı" on={() => nav.navigate('Dualar')} /><Kisa n="mosque" t="Namaz" on={() => nav.navigate('Namaz')} /><Kisa n="repeat" t="Tesbih" on={() => nav.navigate('Tesbih')} /></Row></View>,
    ayet: () => gk('ayet', 'Günün ayeti'), hadis: () => gk('hadis', 'Günün hadisi'), dua: () => gk('dua', 'Günün duası'),
    duvar: () => wall.data?.length ? <Card key="w" onPress={() => nav.navigate('Dualar')} style={{ gap: 10 }}><T w={700} s={13} k={c.goldL}>Dua Duvarı</T>{wall.data.map((w) => <View key={w.id}><T numberOfLines={2}>{w.body}</T><Mut>{w.author_name} · {w.amin_count} amin</Mut></View>)}</Card> : null,
  };
  return <Screen onRefresh={() => Promise.all([d.reload(), home.reload(), wall.reload(), kan.reload()])}>
    <Between style={{ minHeight: 54 }}><Row><Image source={require('../../assets/splash-user.png')} style={{ width: 44, height: 44 }} /><View><H s={23}>Nur Sohbet</H><Mut s={12}>{hicri()}</Mut></View></Row>
      {session ? <IconBtn n="bell" label="Bildirimler" onPress={() => nav.navigate('Bildirimler')} /> : null}</Between>
    {home.data?.value?.duyuru ? <Card gold><Row><Icon n="megaphone" k={c.gold} /><T w={600} style={{ flex: 1 }}>{home.data.value.duyuru}</T></Row></Card> : null}
    {b.map((k) => part[k]?.() ?? null)}
    {d.error ? <Mut style={{ textAlign: 'center' }}>{d.error}</Mut> : null}
    <DuaForm open={dua} onClose={() => setDua(false)} onSent={() => void wall.reload()} />
  </Screen>;
}
