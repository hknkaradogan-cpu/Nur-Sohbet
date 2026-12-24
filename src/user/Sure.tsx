import { useIsFocused, useRoute, type RouteProp } from '@react-navigation/native';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { FlatList, Pressable, Text as RNText, View } from 'react-native';
import { Ar, Between, Btn, c, Icon, IconBtn, Mut, Row, Screen, Sheet, T, Toggle, useToast } from '../shared/ui';
import { KURAN } from './kuranMetni';
import { kuran, OKUYAN, useKuran } from './kuranCalar';
import { useNav, type Routes } from './nav';
import { setPref, usePrefs } from './store';
import { yer } from './takip';
import { zamanlar } from './takipVeri';

// Okunan yer ayrı tutulur: işaret ilerlerken yalnızca o ayet yeniden çizilir.
type Secim = { n: number; a: number; k: number }; let secim: Secim = { n: 0, a: 0, k: -1 }; const ss = new Set<() => void>();
const sec = (x: Secim) => { if (x.n === secim.n && x.a === secim.a && x.k === secim.k) return; secim = x; ss.forEach((f) => f()); };
const YOK = -2; // bu ayet okunmuyor;  -1: okunuyor ama kelime zamanı yok
const useSecim = (n: number, a: number) => useSyncExternalStore((f) => { ss.add(f); return () => ss.delete(f); }, () => (secim.n === n && secim.a === a ? secim.k : YOK));

const Kelime = memo(function Kelime({ w, s, d, y }: { w: string; s: number; d: 0 | 1 | 2; y?: (v: number) => void }) {
  return <View style={{ paddingHorizontal: s * 0.146, marginBottom: -s * 0.12 }} onLayout={y ? (e) => y(e.nativeEvent.layout.y) : undefined}>
    <RNText style={{ fontFamily: 'AmiriQuran_400Regular', fontSize: s, lineHeight: Math.round(s * 2.35), paddingTop: Math.round(s * 0.06), paddingBottom: Math.round(s * 0.45), color: d === 1 ? c.gold : d === 2 ? '#e3cf95' : c.text }}>{w}</RNText>
    {d === 1 ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: -s * 0.06, alignItems: 'center' }}><Icon n="hand-pointing" s={Math.round(s * 0.86)} k={c.goldL} /></View> : null}</View>;
});
type AyetP = { n: number; a: number; metin: string; meal: string | null; s: number; iz: boolean; cal: (a: number) => void; isaretle: (a: number) => void; satir: (a: number, i: number, y: number) => void };
const Ayet = memo(function Ayet({ n, a, metin, meal, s, iz, cal, isaretle, satir }: AyetP) {
  const k = useSecim(n, a); const on = k !== YOK; const kel = useMemo(() => metin.split(' '), [metin]); const uzun = kel.length > 6;
  return <View style={{ borderBottomWidth: 1, borderColor: '#1f2e55' }}>{on ? <View pointerEvents="none" style={{ position: 'absolute', right: -17, top: s * 1.15 }}><Icon n="arrow-left" s={17} k={c.gold} /></View> : null}
    <Pressable accessibilityRole="button" accessibilityLabel={`${a}. ayet, ${on ? 'okunuyor' : 'buradan dinle'}`} onPress={() => cal(a)} onLongPress={() => isaretle(a)} style={{ paddingHorizontal: 6, paddingTop: 4, paddingBottom: 10, borderRadius: 12, backgroundColor: on ? '#1b2e60' : 'transparent' }}>
      <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap' }}>{kel.map((w, i) => <Kelime key={i} w={w} s={s} d={!on || k < 0 ? 0 : i === k ? 1 : i < k ? 2 : 0} y={uzun ? (v) => satir(a, i, v) : undefined} />)}</View>
      {meal ? <T s={15} k={on ? '#ffffff' : '#c3cce0'} style={{ marginTop: 6 }}>{meal}</T> : null}
      <Row style={{ justifyContent: 'space-between', marginTop: 7 }}><View style={{ minWidth: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: iz ? c.gold : '#4a5a80', backgroundColor: iz ? '#3a3214' : 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}><T w={700} k={c.goldL} s={13} style={{ lineHeight: 16 }}>{a}</T></View><Icon n={on ? 'speaker-simple-high' : 'play'} s={17} k={on ? c.gold : '#5a6a90'} /></Row></Pressable></View>;
});
const Besmele = ({ n, s }: { n: number; s: number }) => { const on = useSecim(n, 0) !== YOK; return <Ar s={s * 0.95} style={{ textAlign: 'center', color: on ? c.gold : c.text }}>{KURAN[0].v[0]}</Ar>; };
const Sayac = ({ n, top }: { n: number; top: number }) => { const a = useSyncExternalStore((f) => { ss.add(f); return () => ss.delete(f); }, () => (secim.n === n ? secim.a : -1)); return <Mut s={12} numberOfLines={1}>{a > 0 ? `${a}. ayet okunuyor, ${top} ayet` : a === 0 ? 'Besmele' : `${top} ayet`}</Mut>; };

/** Sureyi oku, dinle ve takip et: okunan kelime parmakla gösterilir, sayfa kendiliğinden kayar, altında Türkçe meali vardır. */
export function SureScreen() {
  const nav = useNav(); const { n } = useRoute<RouteProp<Routes, 'Sure'>>().params; const s = KURAN[n - 1]; const p = usePrefs(); const k = useKuran(); const toast = useToast(); const odak = useIsFocused();
  const [ayar, setAyar] = useState(false); const [kim, setKim] = useState(false); const [elle, setElle] = useState(false); const elleR = useRef(false); elleR.current = elle; const list = useRef<FlatList<string>>(null); const boy = useRef(500); const ys = useRef<Record<number, number[]>>({}); const sonSatir = useRef('');
  const benim = !k.canli && k.sure === n; const caliyor = benim && k.on; const z = useMemo(() => zamanlar(k.okuyan, n), [k.okuyan, n]); const meal = useMemo(() => (p.meal ? (require('../../assets/meal.json') as { surum: string; v: string[][] }).v[n - 1] : null), [p.meal, n]);
  const init = p.last?.s === n ? p.last.a : 1;
  const git = useCallback((a: number, y = 0) => list.current?.scrollToIndex({ index: Math.max(0, a - 1), viewPosition: 0, viewOffset: boy.current * 0.28 - y, animated: true }), []);
  const cal = useCallback((a: number) => { setElle(false); const y = zamanlar(kuran.durum().okuyan, n); void kuran.ayet(n, a > 1 ? y.bas[a - 1] / 1000 : 0); if (a > 1) sec({ n, a, k: y.kelime[a - 1] ? 0 : -1 }); }, [n]);
  const isaretle = useCallback((a: number) => { setPref({ last: { s: n, a } }); toast(`Yer imi: ${KURAN[n - 1].n} ${a}. ayet`); }, [n, toast]);
  const satir = useCallback((a: number, i: number, y: number) => { (ys.current[a] ??= [])[i] = y; }, []);
  useEffect(() => { ys.current = {}; sonSatir.current = ''; setElle(false); }, [n]);
  // Okunan yeri izle
  useEffect(() => {
    if (!benim) { if (secim.n === n) sec({ n: 0, a: 0, k: -1 }); return; }
    const f = () => { const q = yer(z, kuran.konum()); sec({ n, ...q }); }; if (caliyor) f(); if (!caliyor || !odak) return; const t = setInterval(f, 80); return () => clearInterval(t);
  }, [benim, caliyor, odak, z, n]);
  // Sayfayı okunan satıra kaydır, kalınan yeri sakla
  useEffect(() => { let ay = 0; const f = () => { if (secim.n !== n || !secim.a) return; const { a, k: w } = secim; if (a !== ay) { ay = a; setPref({ last: { s: n, a } }); } const y = w >= 0 ? ys.current[a]?.[w] ?? 0 : 0; const st = `${a}:${Math.round(y)}`; if (st === sonSatir.current) return; sonSatir.current = st; if (!elleR.current) git(a, y); }; ss.add(f); return () => { ss.delete(f); }; }, [n, git]);
  // Sure bitince dinlenen sıradaki sureye geç
  const onceki = useRef({ benim, sure: k.sure }); useEffect(() => { const o = onceki.current; onceki.current = { benim, sure: k.sure }; if (odak && o.benim && !k.canli && k.sure === n + 1 && k.on) nav.setParams({ n: n + 1 } as never); }, [k.sure, k.on, k.canli, benim, n, nav, odak]);
  const ac = () => { if (caliyor) kuran.dur(); else if (benim && k.pos > 0) { setElle(false); kuran.gecis(); } else cal(init); };
  const adim = (d: number) => { const a = secim.n === n ? secim.a : init; const h = Math.max(1, Math.min(s.v.length, a + d)); cal(h); git(h); };
  const oku = OKUYAN.find((o) => o[0] === k.okuyan)![1];
  return <Screen title={s.n} back={nav.goBack} scroll={false} pad={false} right={<IconBtn n="text-aa" label="Yazı ve meal ayarları" onPress={() => setAyar(true)} />}
    footer={<View style={{ borderTopWidth: 1, borderColor: '#4d4228', backgroundColor: '#0d1a38', paddingHorizontal: 14, paddingVertical: 8 }}>{k.hata && benim ? <T s={13} k="#f0b7a8">Tilavet açılamadı. Bağlantını kontrol et.</T> : null}
      <Between><Pressable accessibilityRole="button" accessibilityLabel={`Okuyan ${oku}, değiştir`} onPress={() => setKim(true)} style={{ flex: 1 }}><Row gap={5}><T w={600} s={14} numberOfLines={1} style={{ flexShrink: 1 }}>{oku}</T><Icon n="caret-down" s={14} k={c.goldL} /></Row><Sayac n={n} top={s.v.length} /></Pressable>
        <Row gap={2}><IconBtn n="skip-back" label="Önceki ayet" onPress={() => adim(-1)} /><View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }}><IconBtn n={caliyor ? 'pause' : 'play'} s={23} k={c.ink} label={caliyor ? 'Durdur' : 'Sureyi dinle'} onPress={ac} /></View><IconBtn n="skip-forward" label="Sonraki ayet" onPress={() => adim(1)} /></Row></Between></View>}>
    <FlatList key={n} ref={list} data={s.v} keyExtractor={(_, i) => String(i)} initialNumToRender={Math.min(s.v.length, 5)} maxToRenderPerBatch={5} windowSize={9} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 30 }} onLayout={(e) => { boy.current = e.nativeEvent.layout.height; if (init > 1 && !caliyor) setTimeout(() => list.current?.scrollToIndex({ index: init - 1, viewPosition: 0.15, animated: false }), 60); }}
      onScrollBeginDrag={() => { if (caliyor) setElle(true); }} onScrollToIndexFailed={(e) => { list.current?.scrollToOffset({ offset: e.averageItemLength * e.index, animated: false }); setTimeout(() => list.current?.scrollToIndex({ index: e.index, viewPosition: 0.2, animated: false }), 120); }}
      ListHeaderComponent={n !== 1 && n !== 9 ? <Besmele n={n} s={p.boyut} /> : undefined} ListFooterComponent={<Mut s={12} style={{ paddingTop: 16, textAlign: 'center' }}>{p.meal ? `Meal: Dr. Ali Özek ve arkadaşları, Rowad Tercüme Merkezi denetiminde. Kaynak: QuranEnc.com, sürüm ${(require('../../assets/meal.json') as { surum: string }).surum}\n` : ''}Tilavet ve ayet zamanları: mp3quran.net. Kelime zamanları quran-align (CC BY 4.0) verisinden türetildi.</Mut>}
      renderItem={({ item, index }) => <Ayet n={n} a={index + 1} metin={item} meal={meal?.[index] ?? null} s={p.boyut} iz={p.last?.s === n && p.last.a === index + 1} cal={cal} isaretle={isaretle} satir={satir} />} />
    {elle && caliyor ? <View style={{ position: 'absolute', bottom: 12, alignSelf: 'center' }}><Btn small icon="hand-pointing" title="Okunan yere dön" onPress={() => { setElle(false); if (secim.n === n) git(secim.a, secim.k >= 0 ? ys.current[secim.a]?.[secim.k] ?? 0 : 0); }} /></View> : null}
    <Sheet open={ayar} onClose={() => setAyar(false)} title="Görünüm"><Toggle title="Türkçe meal" sub="Her ayetin altında gösterilir." value={p.meal} onChange={(v) => setPref({ meal: v })} /><Between><T w={600}>Arapça yazı boyu</T><Row gap={4}><IconBtn n="minus" label="Küçült" disabled={p.boyut <= 22} onPress={() => setPref({ boyut: p.boyut - 2 })} /><T w={700} k={c.goldL}>{p.boyut}</T><IconBtn n="plus" label="Büyüt" disabled={p.boyut >= 44} onPress={() => setPref({ boyut: p.boyut + 2 })} /></Row></Between><Mut>Bir ayete dokununca oradan okunur. Yer imi koymak için ayete basılı tut.</Mut></Sheet>
    <OkuyanSheet open={kim} onClose={() => setKim(false)} /></Screen>;
}
export function OkuyanSheet({ open, onClose }: { open: boolean; onClose: () => void }) { const k = useKuran(); return <Sheet open={open} onClose={onClose} title="Okuyan">{OKUYAN.map(([u, n]) => <Btn key={u} kind={k.okuyan === u ? 'gold' : 'line'} title={n} onPress={() => { kuran.okuyan(u); onClose(); }} />)}</Sheet>; }
