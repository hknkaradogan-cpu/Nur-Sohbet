import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import type { IconName } from '../shared/icons';
import { NamazVaktiBar } from '../shared/Reklam';
import { useTick } from '../shared/useLoad';
import { Between, c, Card, Empty, Field, Icon, Mut, Pill, Row, Screen, T, trUp, useToast } from '../shared/ui';
import type { VakitK } from './ezan/hesap';
import { dilim, iller, trYer, turkiye, ulkeYerleri, ULKELER, type YerSecenek } from './ezan/yerler';
import { useNav } from './nav';
import { Note } from './parts';
import { setPref, usePrefs } from './store';
import { hicri, kalan, simdiki, sonraki, vakitler, yerelGun } from './vakit';

const VSIM: Record<VakitK, IconName> = { fajr: 'moon', sunrise: 'sun-horizon', dhuhr: 'sun', asr: 'sun-dim', maghrib: 'sun-horizon', isha: 'moon-stars' };
/** Günün vakitleri. Ezan sesi yoktur; ezan için alttaki Namaz Vakti çubuğu vardır. */
export function NamazScreen() {
  const nav = useNav(); const p = usePrefs(); useTick(1000); const now = new Date(); const g = vakitler(p.yer, now); const s = sonraki(p.yer, now); const su = simdiki(p.yer, now);
  return <Screen title="Namaz vakitleri" back={nav.goBack} footer={<NamazVaktiBar />}>
    <Card gold style={{ alignItems: 'center', gap: 3, paddingVertical: 18 }}><Pressable accessibilityRole="button" accessibilityLabel={`Yer ${p.yer.ad}, değiştir`} onPress={() => nav.navigate('Yer')}><Row gap={6}><Icon n="map-pin" s={18} k={c.gold} /><T w={700} s={17}>{p.yer.ad}</T><Icon n="caret-down" s={14} k={c.goldL} /></Row></Pressable><Mut>{[now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }), hicri()].filter(Boolean).join(' · ')}</Mut>
      <T s={15} style={{ marginTop: 10 }}>{s.ad} vaktine</T><T w={700} s={42} k={c.goldL} style={{ fontVariant: ['tabular-nums'], lineHeight: 50 }}>{kalan(s.at.getTime() - now.getTime())}</T></Card>
    <Card style={{ paddingVertical: 4, paddingHorizontal: 6 }}>{g.map((v, i) => <Row key={v.k} gap={12} style={{ minHeight: 50, paddingHorizontal: 9, borderRadius: 12, backgroundColor: v.k === su ? '#24386d' : 'transparent', borderTopWidth: i ? 1 : 0, borderColor: '#22325c' }}><Icon n={VSIM[v.k]} s={21} k={v.k === su ? c.gold : c.mut} /><T w={700} s={16} style={{ flex: 1 }}>{v.ad}</T><T w={700} s={19} k={v.k === s.k ? c.goldL : c.text}>{v.saat}</T></Row>)}</Card>
    <Note>Vakitler telefonda, Diyanet yöntemiyle hesaplanır. Takvimden 1-2 dakika farklı olabilir.</Note></Screen>;
}
const duz = (x: string) => trUp(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/I/g, 'I');
export function YerScreen() {
  const nav = useNav(); const p = usePrefs(); const toast = useToast(); const [s, setS] = useState(''); const [dis, setDis] = useState(false); const [il, setIl] = useState<string | null>(null); const [ulke, setUlke] = useState<[string, string, string[]] | null>(null); const [liste, setListe] = useState<YerSecenek[] | null>(null);
  const sec = (y: typeof p.yer) => { setPref({ yer: y }); toast(`Vakitler ${y.ad} için gösteriliyor.`); nav.goBack(); };
  const ulkeAc = async (u: [string, string, string[]]) => { setUlke(u); setS(''); setListe(null); try { setListe(await ulkeYerleri(u[0])); } catch { toast('Şehirler yüklenemedi. İnterneti kontrol et.', true); setUlke(null); } };
  const q = duz(s.trim()); const sonuc = useMemo(() => { const l = dis ? liste ?? [] : turkiye(); if (!q) return dis ? l : il ? l.filter((x) => x.bolge === il || (x.ad === il && !x.bolge)) : []; return l.map((x) => ({ x, a: duz(x.ad), b: duz(x.bolge) })).filter(({ a, b }) => a.includes(q) || b.startsWith(q)).sort((m, n) => Number(n.a.startsWith(q)) - Number(m.a.startsWith(q))).slice(0, 120).map(({ x }) => x); }, [dis, liste, il, q]);
  const geri = () => { if (il) setIl(null); else if (ulke) { setUlke(null); setS(''); } else nav.goBack(); };
  const Satir = ({ t, alt, on }: { t: string; alt?: string; on: () => void }) => <Pressable accessibilityRole="button" accessibilityLabel={alt ? `${t}, ${alt}` : t} onPress={on} style={{ minHeight: 50, justifyContent: 'center', borderBottomWidth: 1, borderColor: '#1f2e55' }}><Between><View style={{ flex: 1 }}><T w={600}>{t}</T>{alt ? <Mut s={12}>{alt}</Mut> : null}</View><Icon n="caret-right" s={15} k="#5a6a90" /></Between></Pressable>;
  const satirlar: { k: string; t: string; alt?: string; on: () => void }[] = dis && !ulke ? ULKELER().filter((u) => u[0] !== 'TR' && (!q || duz(u[1]).includes(q))).map((u) => ({ k: u[0], t: u[1], on: () => void ulkeAc(u) })) : !dis && !il && !q ? iller().map((x) => ({ k: x, t: x, on: () => setIl(x) })) :
    sonuc.map((x, i) => ({ k: `${x.ad}|${x.bolge}|${i}`, t: x.ad, alt: x.bolge && x.bolge !== x.ad ? x.bolge : undefined, on: () => sec(ulke ? { ad: x.ad, bolge: ulke[1], lat: x.lat, lon: x.lon, tz: dilim(ulke[2], x.lon, (tz) => yerelGun(tz, new Date()).fark), ulke: ulke[0] } : trYer(x)) }));
  return <Screen title={il ?? ulke?.[1] ?? 'Yer seç'} back={geri} scroll={false}>{il || ulke ? null : <><Row gap={8} style={{ marginBottom: 10 }}><Pill title="Türkiye" on={!dis} onPress={() => { setDis(false); setS(''); }} /><Pill title="Yurt dışı" on={dis} onPress={() => { setDis(true); setS(''); }} /></Row></>}
    {il ? null : <Field icon="magnifying-glass" placeholder={dis && !ulke ? 'Ülke ara' : dis ? 'Şehir ara' : 'İl ya da ilçe ara'} value={s} onChangeText={setS} style={{ marginBottom: 6 }} />}
    {ulke && !liste ? <View style={{ padding: 40 }}><ActivityIndicator color={c.gold} size="large" /></View> : <FlatList data={satirlar} keyExtractor={(x) => x.k} keyboardShouldPersistTaps="handled" initialNumToRender={16} contentContainerStyle={{ paddingBottom: 24 }} ListEmptyComponent={<Empty icon="map-pin" title="Bulunamadı" />} renderItem={({ item: x }) => <Satir t={x.t} alt={x.alt} on={x.on} />} ListFooterComponent={<Mut s={11} style={{ paddingTop: 12 }}>Yer verisi: countries-states-cities-database (ODbL). Konumun hiçbir yere gönderilmez.</Mut>} />}</Screen>;
}
