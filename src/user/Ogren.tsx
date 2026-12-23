import type { RouteProp } from '@react-navigation/native';
import { useRoute } from '@react-navigation/native';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useAuth } from '../shared/auth';
import { radio, useRadio } from '../shared/radio';
import { Ar, Between, Btn, c, Card, Empty, Field, H, Icon, IconBtn, Mut, Row, Screen, Sheet, T, trUp, useToast } from '../shared/ui';
import { DERSLER, KISA_SURELER, sekiller, sinav, type Harf } from './dersler';
import { useNav, type Routes } from './nav';
import { Note } from './parts';
import { saveScore, setPref, usePrefs } from './store';

export const KURAN = require('../../assets/kuran.json') as { n: string; a: string; m: boolean; v: string[] }[];
/** Harf ve hece seslendirmesi: telefonun kendi Arapça sesi. */
function useOku() { const toast = useToast(); return async (t: string) => { const v = await Speech.getAvailableVoicesAsync().catch(() => []); if (!v.some((x) => x.language.toLowerCase().startsWith('ar'))) { toast('Telefonunda Arapça ses yüklü değil. Ayarlar, Metin okuma bölümünden Arapça sesi indirebilirsin.', true); return; } await Speech.stop(); Speech.speak(t, { language: 'ar', rate: 0.7 }); }; }
const Bar = ({ p }: { p: number }) => <View style={{ height: 6, borderRadius: 3, backgroundColor: '#26365c', overflow: 'hidden' }}><View style={{ height: 6, width: `${p}%`, backgroundColor: c.gold }} /></View>;
export function OgrenScreen() {
  const nav = useNav(); const p = usePrefs(); const done = DERSLER.filter((d) => (p.progress[d.key] ?? 0) >= 70).length;
  return <Screen title="Kur'an Öğren">
    <Card gold style={{ gap: 8 }}><Between><T w={700}>İlerlemen</T><T w={700} k={c.goldL}>{done} / {DERSLER.length} ders</T></Between><Bar p={(done / DERSLER.length) * 100} /><Mut>Bir dersi tamamlamak için sınavından en az 70 al.</Mut></Card>
    <Card onPress={() => (p.last ? nav.navigate('Sure', { n: p.last.s }) : nav.navigate('Sureler'))}><Row><Icon n="book-open-text" k={c.gold} s={28} /><View style={{ flex: 1 }}><T w={700}>Kur'an-ı Kerim</T><Mut>{p.last ? `Kaldığın yer: ${KURAN[p.last.s - 1].n} ${p.last.a}` : '114 sure, ayet ayet dinleme'}</Mut></View><Btn small kind="text" title="Sureler" onPress={() => nav.navigate('Sureler')} /></Row></Card>
    <H s={17}>Dersler</H>{DERSLER.map((d, i) => { const s = p.progress[d.key]; return <Card key={d.key} onPress={() => nav.navigate('Ders', { key: d.key })}><Row gap={13}><View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: (s ?? 0) >= 70 ? c.gold : '#1d2f5a' }}>{(s ?? 0) >= 70 ? <Icon n="check-circle" k={c.ink} /> : <T w={700}>{i + 1}</T>}</View><View style={{ flex: 1 }}><T w={700}>{d.baslik}</T><Mut>{d.ozet}</Mut></View>{s !== undefined ? <T w={700} k={c.goldL}>{s}</T> : null}</Row></Card>; })}
    <H s={17}>Kısa sureler</H><Row style={{ flexWrap: 'wrap' }} gap={8}>{KISA_SURELER.map((n) => <Btn key={n} small kind="line" title={KURAN[n - 1].n} onPress={() => nav.navigate('Sure', { n })} />)}</Row>
    <Note>Harflerin mahreçleri en doğru şekilde bir hocadan öğrenilir. Bu bölüm başlangıç ve tekrar içindir.</Note></Screen>;
}
export function DersScreen() {
  const nav = useNav(); const { key } = useRoute<RouteProp<Routes, 'Ders'>>().params; const i = DERSLER.findIndex((d) => d.key === key); const d = DERSLER[i]; const { session } = useAuth(); const oku = useOku();
  const [h, setH] = useState<Harf | null>(null); const [quiz, setQuiz] = useState<ReturnType<typeof sinav> | null>(null); const [at, setAt] = useState(0); const [pick, setPick] = useState<string | null>(null); const [ok, setOk] = useState(0); const [score, setScore] = useState<number | null>(null);
  const start = () => { setQuiz(sinav(d)); setAt(0); setOk(0); setPick(null); setScore(null); };
  const next = () => { if (at + 1 < quiz!.length) { setAt(at + 1); setPick(null); return; } const s = Math.round((ok / quiz!.length) * 100); setScore(s); setQuiz(null); void saveScore(d.key, s, session?.user.id); };
  if (quiz) { const s = quiz[at]; return <Screen title="Mini sınav" back={() => setQuiz(null)}><Bar p={((at + (pick ? 1 : 0)) / quiz.length) * 100} /><Card gold style={{ alignItems: 'center', paddingVertical: 24 }}><Ar s={54} style={{ textAlign: 'center' }}>{s.soru.a}</Ar></Card><T w={600} style={{ textAlign: 'center' }}>Hangisi doğru?</T>
    {s.secenek.map((o) => { const right = pick && o === s.soru.o, wrong = pick === o && !right; return <Pressable key={o} accessibilityRole="button" disabled={!!pick} onPress={() => { setPick(o); if (o === s.soru.o) setOk(ok + 1); }} style={{ minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: right ? c.green : wrong ? c.red : '#3a4a72', backgroundColor: right ? '#1d5a3c' : wrong ? '#6b2a24' : '#15254a', alignItems: 'center', justifyContent: 'center', padding: 10 }}><T w={600} s={17}>{o}</T></Pressable>; })}
    {pick ? <><T style={{ textAlign: 'center' }} k={pick === s.soru.o ? c.green : '#f0b7a8'}>{pick === s.soru.o ? 'Doğru' : `Doğrusu: ${s.soru.o}`}</T><Btn title={at + 1 < quiz.length ? 'Devam' : 'Sonucu gör'} onPress={next} /></> : null}</Screen>; }
  return <Screen title={d.baslik} back={nav.goBack}>
    {score !== null ? <Card gold style={{ alignItems: 'center', gap: 8, padding: 20 }}><T w={700} s={34} k={c.goldL}>{score}</T><T w={600}>{score >= 70 ? 'Ders tamamlandı, maşallah.' : 'Biraz daha tekrar edip yeniden dene.'}</T><Row gap={8}><Btn small kind="line" title="Tekrar dene" onPress={start} />{score >= 70 && DERSLER[i + 1] ? <Btn small title="Sonraki ders" onPress={() => { setScore(null); nav.navigate('Ders', { key: DERSLER[i + 1].key }); }} /> : null}</Row></Card> : null}
    {d.anlatim.map((x) => <T key={x}>{x}</T>)}
    <Row style={{ flexWrap: 'wrap' }} gap={9}>{d.kartlar.map((k, n) => <Pressable key={n} accessibilityRole="button" accessibilityLabel={k.o} onPress={() => { if (d.harfler) setH(d.harfler[n]); void oku(k.a); }} style={{ minWidth: d.harfler ? 92 : 100, flexGrow: 1, flexBasis: k.a.length > 8 ? '100%' : '28%', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 6, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: '#14234a' }}><Ar s={32} style={{ textAlign: 'center' }}>{k.a}</Ar><T w={600} s={14}>{k.o}</T>{k.n ? <Mut s={12}>{k.n}</Mut> : null}</Pressable>)}</Row>
    <Btn icon="star" title="Mini sınava başla" onPress={start} />
    <Sheet open={!!h} onClose={() => setH(null)} title={h?.ad ?? ''}><T>{h?.ses}</T>{h?.kalin ? <Mut>Kalın harflerdendir.</Mut> : null}<Row gap={8}>{h ? sekiller(h).map((f) => <View key={f.ad} style={{ flex: 1, alignItems: 'center', backgroundColor: '#1a2c55', borderRadius: 12, paddingVertical: 8 }}><Ar s={32} style={{ textAlign: 'center' }}>{f.v}</Ar><Mut s={12}>{f.ad}</Mut></View>) : null}</Row>{h && !h.bitisir ? <Mut>Kendinden sonraki harfe bitişmez.</Mut> : null}<Btn kind="line" icon="speaker-simple-high" title="Dinle" onPress={() => void oku(h!.h)} /></Sheet>
  </Screen>;
}
export function SurelerScreen() {
  const nav = useNav(); const [s, setS] = useState(''); const n = (x: string) => trUp(x).normalize('NFD').replace(/[\u0300-\u036f']/g, ''); const list = useMemo(() => KURAN.map((x, i) => ({ ...x, i: i + 1 })).filter((x) => !s || n(x.n).includes(n(s.trim())) || String(x.i) === s.trim()), [s]);
  return <Screen title="Kur'an-ı Kerim" back={nav.goBack} scroll={false}><Field icon="magnifying-glass" placeholder="Sure ara" value={s} onChangeText={setS} style={{ marginBottom: 10 }} />
    <FlatList data={list} keyExtractor={(x) => String(x.i)} initialNumToRender={14} keyboardShouldPersistTaps="handled" ListEmptyComponent={<Empty icon="magnifying-glass" title="Sure bulunamadı" />} renderItem={({ item: x }) => <Pressable accessibilityRole="button" onPress={() => nav.navigate('Sure', { n: x.i })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, borderBottomWidth: 1, borderColor: '#1f2e55' }}><T w={700} k={c.goldL} style={{ width: 34 }}>{x.i}</T><View style={{ flex: 1 }}><T w={600} s={16}>{x.n}</T><Mut>{x.m ? 'Mekke' : 'Medine'} · {x.v.length} ayet</Mut></View><Ar s={20}>{x.a}</Ar></Pressable>} /></Screen>;
}
const pad = (n: number) => String(n).padStart(3, '0');
export function SureScreen() {
  const nav = useNav(); const { n } = useRoute<RouteProp<Routes, 'Sure'>>().params; const s = KURAN[n - 1]; const p = usePrefs(); const r = useRadio(); const toast = useToast();
  const pl = useRef<AudioPlayer | null>(null); const [on, setOn] = useState<number | null>(null); const list = useRef<FlatList>(null); const onRef = useRef<number | null>(null);
  const play = (a: number | null) => { onRef.current = a; setOn(a); if (a === null) { pl.current?.pause(); return; } if (r.on) radio.stop();
    if (!pl.current) { pl.current = createAudioPlayer(null, { updateInterval: 500 }); pl.current.addListener('playbackStatusUpdate', (x) => { if (x.error) { toast('Tilavet yüklenemedi. Bağlantını kontrol et.', true); play(null); } else if (x.didJustFinish && onRef.current !== null) play(onRef.current < s.v.length ? onRef.current + 1 : null); }); }
    pl.current.replace({ uri: `https://everyayah.com/data/Alafasy_128kbps/${pad(n)}${pad(a)}.mp3` }); pl.current.play(); setPref({ last: { s: n, a } }); list.current?.scrollToIndex({ index: a - 1, viewPosition: 0.3, animated: true }); };
  useEffect(() => () => { onRef.current = null; pl.current?.remove(); }, []);
  const init = p.last?.s === n ? p.last.a - 1 : 0;
  return <Screen title={s.n} back={nav.goBack} scroll={false} right={<IconBtn n={on ? 'pause' : 'play'} label={on ? 'Durdur' : 'Sureyi dinle'} onPress={() => play(on ? null : init + 1)} />}>
    <FlatList ref={list} data={s.v} keyExtractor={(_, i) => String(i)} initialNumToRender={Math.min(s.v.length, 12)} onScrollToIndexFailed={(e) => { list.current?.scrollToOffset({ offset: e.averageItemLength * e.index, animated: false }); setTimeout(() => list.current?.scrollToIndex({ index: e.index, viewPosition: 0.3 }), 120); }} onLayout={() => { if (init > 0 && on === null) list.current?.scrollToIndex({ index: init, viewPosition: 0.2, animated: false }); }}
      ListHeaderComponent={n !== 1 && n !== 9 ? <Ar s={25} style={{ textAlign: 'center' }}>{KURAN[0].v[0]}</Ar> : undefined} contentContainerStyle={{ paddingBottom: 30 }}
      renderItem={({ item, index }) => <Pressable accessibilityRole="button" accessibilityLabel={`${index + 1}. ayet, dinle`} onPress={() => play(on === index + 1 ? null : index + 1)} onLongPress={() => { setPref({ last: { s: n, a: index + 1 } }); toast(`Yer imi: ${s.n} ${index + 1}`); }} style={{ paddingVertical: 10, paddingHorizontal: 8, borderBottomWidth: 1, borderColor: '#1f2e55', backgroundColor: on === index + 1 ? '#22366a' : 'transparent', borderRadius: 10 }}><Ar s={27}>{item}</Ar><Row style={{ justifyContent: 'space-between' }}><T w={700} k={c.goldL} s={13}>{index + 1}</T><Icon n={on === index + 1 ? 'pause' : 'play'} s={16} k={p.last?.s === n && p.last.a === index + 1 ? c.gold : '#5a6a90'} /></Row></Pressable>} /></Screen>;
}
