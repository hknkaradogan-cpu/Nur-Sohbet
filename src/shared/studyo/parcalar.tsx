import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, PanResponder, Pressable, View, type StyleProp, type TextProps, type ViewStyle } from 'react-native';
import type { IconName } from '../icons';
import { Icon, T } from '../ui';
import { dinleDurum, dinleOlcu, durum, sonOlcu } from './motor';
import type { Olcu } from './tur';

export const R = { yazi: '#eef2fb', sonuk: '#a9b9e2', altin: '#f3d489', koyu: '#1a1405', cizgi: '#3a66d988', kirmizi: '#c22c31', yesil: '#13984c', panel: ['#12275f', '#081536'] as const, sari: ['#f8dc92', '#d9a63f'] as const };
export const useDurum = () => useSyncExternalStore(dinleDurum, durum, durum);
/** Gösterge verisinden türetilen küçük bir değer; yalnızca değer değişince ekran çizilir. */
export function useOlcu<X extends string | number | boolean>(sec: (o: Olcu) => X): X { const [v, setV] = useState(() => sec(sonOlcu())); const s = useRef(sec); s.current = sec; useEffect(() => dinleOlcu((o) => setV(s.current(o))), []); return v; }
/** Konsol yazısı: tek satır, telefonun dev yazı ayarında bile düzeni bozmaz. */
export const Y = (p: TextProps & { w?: 400 | 500 | 600 | 700; s?: number; k?: string }) => <T k={R.yazi} numberOfLines={1} maxFontSizeMultiplier={1.1} {...p} />;
export const Panel = ({ children, style, vurgu }: { children?: React.ReactNode; style?: StyleProp<ViewStyle>; vurgu?: string | null }) => <LinearGradient colors={R.panel} style={[{ borderRadius: 13, borderWidth: vurgu ? 2 : 1, borderColor: vurgu ?? R.cizgi, overflow: 'hidden' }, style]}>{children}</LinearGradient>;

const duzey = (x: number) => (x > 0.0008 ? Math.max(0, Math.min(1, (20 * Math.log10(x) + 46) / 45)) : 0);
/** Ses göstergesi: mikserden gelen gerçek tepe değerini gösterir. */
export const Gosterge = React.memo(function Gosterge({ o, renk, h, w = 9, n = 14 }: { o: 'm' | 'v' | 'u' | 'o' | 'e' | 'c'; renk: string; h: number; w?: number; n?: number }) {
  const v = useRef(new Animated.Value(0)).current; const tut = useRef(0); const son = useRef(-1);
  useEffect(() => dinleOlcu((x) => { tut.current = Math.max(duzey(x[o]), tut.current * 0.78 - 0.01); const y = Math.max(0, Math.round(tut.current * n)) / n; if (y !== son.current) { son.current = y; v.setValue(y); } }), [o, n, v]);
  const sut = (yak: boolean) => <View style={{ height: h, width: w, gap: 2, flexDirection: 'column-reverse' }}>{Array.from({ length: n }, (_, i) => <View key={i} style={{ flex: 1, borderRadius: 1.5, backgroundColor: !yak ? '#1a2b5c' : i >= n - 2 ? '#ff5a4d' : i >= n - 4 ? '#ffd24a' : renk }} />)}</View>;
  return <View accessible={false} style={{ height: h, width: w }}>{sut(false)}<Animated.View style={{ position: 'absolute', bottom: 0, left: 0, width: w, overflow: 'hidden', justifyContent: 'flex-end', height: v.interpolate({ inputRange: [0, 1], outputRange: [0, h] }) }}>{sut(true)}</Animated.View></View>;
});
/** Yatay ses göstergesi: yayına giden toplam ses. */
export const Cizgi = React.memo(function Cizgi({ h = 8, n = 30 }: { h?: number; n?: number }) {
  const v = useRef(new Animated.Value(0)).current; const tut = useRef(0); useEffect(() => dinleOlcu((x) => { tut.current = Math.max(duzey(x.c), tut.current * 0.8 - 0.01); v.setValue(Math.max(0, tut.current)); }), [v]); const [g, setG] = useState(0);
  const sat = (yak: boolean) => <View style={{ flexDirection: 'row', gap: 2, height: h, width: g }}>{Array.from({ length: n }, (_, i) => <View key={i} style={{ flex: 1, borderRadius: 1.5, backgroundColor: !yak ? '#1a2b5c' : i >= n - 3 ? '#ff5a4d' : i >= n - 8 ? '#ffd24a' : '#35d977' }} />)}</View>;
  return <View accessible={false} onLayout={(e) => setG(e.nativeEvent.layout.width)} style={{ height: h }}>{g ? <>{sat(false)}<Animated.View style={{ position: 'absolute', left: 0, top: 0, height: h, overflow: 'hidden', width: v.interpolate({ inputRange: [0, 1], outputRange: [0, g] }) }}>{sat(true)}</Animated.View></> : null}</View>;
});
/** Dikey ses kaydırıcısı. "goster" doluysa düğme orada durur (konuşurken kısılan müzik gibi). */
export function Kaydirici({ deger, goster, renk, h, w, etiket, canli, bitti }: { deger: number; goster?: number | null; renk: string; h: number; w: number; etiket: string; canli: (v: number) => void; bitti: (v: number) => void }) {
  const kap = Math.max(16, Math.round(w * 0.52)); const yol = Math.max(1, h - kap); const v = useRef(new Animated.Value(deger)).current; const tut = useRef(false); const son = useRef(deger); const bas = useRef(deger); const f = useRef({ canli, bitti, yol, kap, h }); f.current = { canli, bitti, yol, kap, h };
  useEffect(() => { if (tut.current) return; son.current = deger; v.setValue(goster ?? deger); }, [deger, goster, v]);
  const pr = useMemo(() => { const koy = (x: number) => { const y = Math.max(0, Math.min(100, Math.round(x))); if (y === son.current) return; son.current = y; v.setValue(y); f.current.canli(y); };
    const birak = () => { if (!tut.current) return; tut.current = false; f.current.bitti(son.current); };
    return PanResponder.create({ onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false, onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e) => { tut.current = true; const x = 100 * (1 - (e.nativeEvent.locationY - f.current.kap / 2) / f.current.yol); if (Math.abs(x - son.current) > 14) koy(x); bas.current = son.current; }, onPanResponderMove: (_, g) => koy(bas.current - (g.dy / f.current.yol) * 100), onPanResponderRelease: birak, onPanResponderTerminate: birak }); }, [v]);
  const alt = v.interpolate({ inputRange: [0, 100], outputRange: [0, yol] });
  return <View {...pr.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel={etiket} accessibilityValue={{ min: 0, max: 100, now: deger }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => bitti(Math.max(0, Math.min(100, deger + (e.nativeEvent.actionName === 'increment' ? 5 : -5))))} hitSlop={{ left: 9, right: 7, top: 4, bottom: 4 }} style={{ width: w, height: h }}>
    <View pointerEvents="none" style={{ position: 'absolute', left: w / 2 - 3, width: 6, top: 0, bottom: 0, borderRadius: 4, backgroundColor: '#050b1f', borderWidth: 1, borderColor: '#3a5cb0' }} />
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: w / 2 - 3, width: 6, bottom: 0, height: Animated.add(alt, kap / 2), borderRadius: 4, backgroundColor: renk }} />
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, bottom: alt, width: w, height: kap, borderRadius: 5, overflow: 'hidden', elevation: 4 }}><LinearGradient colors={['#ffffff', '#b9c6e4']} style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 5 }}><View style={{ height: 2, borderRadius: 1, backgroundColor: '#44557f' }} /></LinearGradient></Animated.View></View>;
}
/** Yatay kaydırıcı: ses ayarları penceresinde. */
export function Surgu({ baslik, alt, deger, degis, enCok = 100, birim = '%' }: { baslik: string; alt?: string; deger: number; degis: (v: number) => void; enCok?: number; birim?: string }) {
  const [g, setG] = useState(1); const [v, setV] = useState(deger); const tut = useRef(false); const r = useRef({ g, degis, enCok }); r.current = { g, degis, enCok }; useEffect(() => { if (!tut.current) setV(deger); }, [deger]); const son = useRef(deger);
  const pr = useMemo(() => { const koy = (x: number) => { const y = Math.max(0, Math.min(r.current.enCok, Math.round((x / r.current.g) * r.current.enCok))); son.current = y; setV(y); }; let b = 0;
    return PanResponder.create({ onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false, onShouldBlockNativeResponder: () => true, onPanResponderGrant: (e) => { tut.current = true; b = e.nativeEvent.locationX; koy(b); }, onPanResponderMove: (_, m) => koy(b + m.dx), onPanResponderRelease: () => { tut.current = false; r.current.degis(son.current); }, onPanResponderTerminate: () => { tut.current = false; r.current.degis(son.current); } }); }, []);
  return <View style={{ gap: 4 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w={600}>{baslik}</T><T w={700}>{birim}{v}</T></View>{alt ? <T k={R.sonuk} s={13}>{alt}</T> : null}
    <View {...pr.panHandlers} onLayout={(e) => setG(Math.max(1, e.nativeEvent.layout.width))} accessible accessibilityRole="adjustable" accessibilityLabel={baslik} accessibilityValue={{ min: 0, max: enCok, now: v }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => degis(Math.max(0, Math.min(enCok, v + (e.nativeEvent.actionName === 'increment' ? 5 : -5))))} style={{ height: 40, justifyContent: 'center' }}>
      <View pointerEvents="none" style={{ height: 8, borderRadius: 4, backgroundColor: '#22325c' }}><View style={{ height: 8, borderRadius: 4, width: `${(v / enCok) * 100}%`, backgroundColor: '#dcb35a' }} /></View><View pointerEvents="none" style={{ position: 'absolute', left: Math.max(0, Math.min(g - 26, (v / enCok) * g - 13)), width: 26, height: 26, borderRadius: 13, backgroundColor: '#fff', elevation: 3 }} /></View></View>;
}
export const Anahtar = ({ v }: { v: boolean }) => <View style={{ width: 38, height: 22, borderRadius: 11, padding: 2, backgroundColor: v ? '#18a455' : '#33415f', alignItems: v ? 'flex-end' : 'flex-start' }}><View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff' }} /></View>;
/** Konsolun küçük kare düğmesi. */
export function Dugme({ n, t, on, k = 1, rozet, kirmizi, secili, style, yan }: { n: IconName; t: string; on: () => void; k?: number; rozet?: number; kirmizi?: boolean; secili?: boolean; style?: StyleProp<ViewStyle>; yan?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={rozet ? `${t}, ${rozet} yeni` : t} accessibilityState={{ selected: !!secili }} onPress={on} style={({ pressed }) => [{ borderRadius: 13, overflow: 'hidden', borderWidth: 1, borderColor: kirmizi ? '#ff7c7f' : secili ? '#f3d489' : '#3a66d977', opacity: pressed ? 0.75 : 1 }, style]}>
    <LinearGradient colors={kirmizi ? ['#a4252c', '#6b1319'] : ['#0e2051', '#0a183f']} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: yan ? 7 : 3, flexDirection: yan ? 'row' : 'column', paddingHorizontal: 3 }}><Icon n={n} s={Math.round(20 * k)} k={kirmizi ? '#fff' : R.altin} /><Y s={Math.round(10.5 * k * 2) / 2} w={600}>{t}</Y></LinearGradient>
    {rozet ? <View pointerEvents="none" style={{ position: 'absolute', top: 3, right: 3, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: '#d3302f', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><Y s={10} w={700}>{rozet > 99 ? '99+' : rozet}</Y></View> : null}</Pressable>;
}
