import { LinearGradient } from 'expo-linear-gradient';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, PanResponder, Pressable, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import type { IconName } from '../icons';
import { Icon, T } from '../ui';
import { dinleDurum, dinleOlcu, durum, sonOlcu } from './motor';
import type { Olcu } from './tur';

export const R = { yazi: '#f2f5fd', sonuk: '#a9b9e2', altin: '#ffd964', koyu: '#1a1405', cizgi: '#4267bb99', kirmizi: '#e02424', yesil: '#1fd342', cerceve: '#f0b84c', zemin: '#030817' };
export const useDurum = () => useSyncExternalStore(dinleDurum, durum, durum);
/** Gösterge verisinden türetilen küçük bir değer; yalnızca değer değişince ekran çizilir. */
export function useOlcu<X extends string | number | boolean>(sec: (o: Olcu) => X): X { const [v, setV] = useState(() => sec(sonOlcu())); const s = useRef(sec); s.current = sec; useEffect(() => dinleOlcu((o) => setV(s.current(o))), []); return v; }
/** Konsol yazısı: dar ve kalın, tek satır. Telefonun dev yazı ayarında bile düzeni bozmaz. */
export const Y = ({ w = 500, s = 13, k = R.yazi, style, ...p }: TextProps & { w?: 500 | 700; s?: number; k?: string }) => <Text numberOfLines={1} maxFontSizeMultiplier={1.1} {...p} style={[{ fontFamily: w === 700 ? 'RobotoCondensed_700Bold' : 'RobotoCondensed_500Medium', fontSize: s, lineHeight: Math.round(s * 1.3), color: k, includeFontPadding: false } as TextStyle, style]} />;
/** Altın çerçeveli, hafif ışıklı ana panel. */
export const Cerceve = ({ children, style, ic, isik = true }: { children?: React.ReactNode; style?: StyleProp<ViewStyle>; ic?: StyleProp<ViewStyle>; isik?: boolean }) => <View style={[{ borderRadius: 16, borderWidth: 1.5, borderColor: R.cerceve, backgroundColor: '#050b20', ...(isik ? { boxShadow: '0px 0px 10px #f0a93a55' } : {}) }, style]}><LinearGradient colors={['#0a1738', '#050b20']} style={[{ flex: 1, borderRadius: 14, overflow: 'hidden' }, ic]}>{children}</LinearGradient></View>;
/** Mavi çizgili iç kutu. */
export const Kutu = ({ children, style }: { children?: React.ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ borderRadius: 11, borderWidth: 1, borderColor: R.cizgi, backgroundColor: '#081233' }, style]}>{children}</View>;

const duzey = (x: number) => (x > 0.0008 ? Math.max(0, Math.min(1, (20 * Math.log10(x) + 46) / 45)) : 0);
const renkler = { ses: ['#18c93a', '#1fd342', '#3bdc34', '#6fe21f', '#a6e618', '#d8e514', '#ffe012', '#ffd014', '#ffb716', '#ff9c18', '#ff8a1a', '#ff6a1c'], mavi: ['#16a8ff', '#14c4f4', '#12d5d8', '#13d9a6', '#1ad968', '#3bdc34', '#85e31d', '#c6e616', '#ffe012', '#ffc814', '#ffa617', '#ff7a1b'] };
/** Yatay ses göstergesi: mikserden gelen gerçek tepe değerini gösterir. */
export const Olcer = React.memo(function Olcer({ o, h, n = 14, renk = 'ses', style }: { o: 'm' | 'v' | 'u' | 'o' | 'e' | 'c'; h: number; n?: number; renk?: keyof typeof renkler; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current; const tut = useRef(0); const son = useRef(-1); const [g, setG] = useState(0); const l = renkler[renk];
  useEffect(() => dinleOlcu((x) => { tut.current = Math.max(duzey(x[o]), tut.current * 0.8 - 0.01); const y = Math.max(0, Math.round(tut.current * n)) / n; if (y !== son.current) { son.current = y; v.setValue(y); } }), [o, n, v]);
  const sat = (yak: boolean) => <View style={{ height: h, width: g, flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>{Array.from({ length: n }, (_, i) => <View key={i} style={{ flex: 1, borderRadius: 1.5, height: h * Math.min(1, 0.52 + (i / n) * 0.8), backgroundColor: yak ? l[Math.floor((i / n) * l.length)] : '#1b2a55' }} />)}</View>;
  return <View accessible={false} onLayout={(e) => setG(e.nativeEvent.layout.width)} style={[{ height: h }, style]}>{g ? <>{sat(false)}<Animated.View style={{ position: 'absolute', left: 0, bottom: 0, height: h, overflow: 'hidden', width: v.interpolate({ inputRange: [0, 1], outputRange: [0, g] }) }}>{sat(true)}</Animated.View></> : null}</View>;
});

/** Kaydırıcı sürüklenirken sayfanın kaymasını durdurur. */
export const Kilit = createContext<(tut: boolean) => void>(() => {});
type YolP = { deger: number; renk: string; h: number; etiket: string; canli?: (v: number) => void; bitti: (v: number) => void; enAz?: number; enCok?: number; anlik?: boolean; birim?: string; adim?: number; style?: StyleProp<ViewStyle> };
/** Yatay ses kaydırıcısı. "anlik" açıkken renkli dolgu, müziğin o an yayına giden gerçek düzeyini gösterir: konuşunca iner, susunca geri gelir. Düğme ayarlanan yerde kalır. */
export const Yol = React.memo(function Yol({ deger, renk, h, etiket, canli, bitti, enAz = 0, enCok = 100, anlik, birim = '%', adim = 1, style }: YolP) {
  const kilit = useContext(Kilit); const [g, setG] = useState(0); const kap = Math.round(h * 0.8), yol = Math.max(1, g - kap), kalin = Math.max(5, Math.round(h * 0.34)); const oran = (x: number) => (x - enAz) / (enCok - enAz);
  const v = useRef(new Animated.Value(oran(deger))).current; const dolu = useRef(new Animated.Value(oran(deger))).current; const tut = useRef(false); const son = useRef(deger); const f = useRef({ canli, bitti, yol, kap, kilit }); f.current = { canli, bitti, yol, kap, kilit };
  useEffect(() => { if (tut.current) return; son.current = deger; v.setValue(oran(deger)); if (!anlik || !durum().hazir) dolu.setValue(oran(deger)); }, [deger, anlik]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => (anlik ? dinleOlcu((o) => { if (!tut.current && durum().hazir) dolu.setValue(Math.max(0, Math.min(1, oran(o.anlik)))); }) : undefined), [anlik, dolu]); // eslint-disable-line react-hooks/exhaustive-deps
  const pr = useMemo(() => {
    let surer = false, b = 0, ilk = 0; const koy = (x: number) => { const y = Math.max(enAz, Math.min(enCok, Math.round(x / adim) * adim)); if (y === son.current) return; son.current = y; v.setValue(oran(y)); dolu.setValue(oran(y)); f.current.canli?.(y); };
    const birak = (yaz: boolean) => { f.current.kilit(false); tut.current = false; if (yaz) f.current.bitti(son.current); surer = false; };
    return PanResponder.create({ onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: (_, m) => Math.abs(m.dx) > 4 && Math.abs(m.dx) > Math.abs(m.dy), onPanResponderTerminationRequest: () => !surer, onShouldBlockNativeResponder: () => false,
      onPanResponderGrant: (e) => { surer = false; ilk = e.nativeEvent.locationX; b = son.current; },
      onPanResponderMove: (_, m) => { if (!surer) { if (Math.abs(m.dx) < 4 || Math.abs(m.dy) > Math.abs(m.dx)) return; surer = true; tut.current = true; f.current.kilit(true); } koy(b + (m.dx / f.current.yol) * (enCok - enAz)); },
      onPanResponderRelease: () => { if (!surer) koy(enAz + ((ilk - f.current.kap / 2) / f.current.yol) * (enCok - enAz)); birak(true); }, onPanResponderTerminate: () => birak(surer) });
  }, [v, dolu, enAz, enCok, adim]); // eslint-disable-line react-hooks/exhaustive-deps
  const basamak = (enCok - enAz) / 20;
  return <View {...pr.panHandlers} onLayout={(e) => setG(e.nativeEvent.layout.width)} accessible accessibilityRole="adjustable" accessibilityLabel={etiket} aria-valuenow={deger} accessibilityValue={{ min: enAz, max: enCok, now: deger, text: birim === '%' ? `yüzde ${deger}` : `${deger}${birim}` }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
    onAccessibilityAction={(e) => bitti(Math.round(Math.max(enAz, Math.min(enCok, deger + (e.nativeEvent.actionName === 'increment' ? basamak : -basamak)))))} hitSlop={{ top: 3, bottom: 3 }} style={[{ height: h, justifyContent: 'center' }, style]}>
    <View pointerEvents="none" style={{ height: kalin, borderRadius: kalin, backgroundColor: '#33406b' }}><Animated.View style={{ height: kalin, borderRadius: kalin, backgroundColor: renk, width: dolu.interpolate({ inputRange: [0, 1], outputRange: [kap / 2, Math.max(kap / 2, g - kap / 2)] }) }} /></View>
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: v.interpolate({ inputRange: [0, 1], outputRange: [0, yol] }), top: (h - kap) / 2, width: kap, height: kap, borderRadius: kap / 2, backgroundColor: '#fff', elevation: 4 }} /></View>;
});
/** Ayar penceresindeki kaydırıcı: başlık, açıklama, değer. */
export function Surgu({ baslik, alt, deger, degis, canli, enAz = 0, enCok = 100, birim = '%', adim, renk = '#ffc94d' }: { baslik: string; alt?: string; deger: number; degis: (v: number) => void; canli?: (v: number) => void; enAz?: number; enCok?: number; birim?: string; adim?: number; renk?: string }) {
  const [c, setC] = useState<number | null>(null); const x = c ?? deger;
  return <View style={{ gap: 2 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}><T w={600} style={{ flex: 1 }}>{baslik}</T><T w={700}>{birim === '%' ? `%${x}` : `${x}${birim}`}</T></View>{alt ? <T k={R.sonuk} s={13}>{alt}</T> : null}
    <Yol h={36} renk={renk} etiket={baslik} deger={deger} enAz={enAz} enCok={enCok} birim={birim} adim={adim} canli={(v) => { setC(v); canli?.(v); }} bitti={(v) => { setC(null); degis(v); }} /></View>;
}
/** Konuşma algılama göstergesi: mikrofonun kazançtan önceki düzeyi ve konuşma sayılma çizgisi. */
export const AlgiCubugu = React.memo(function AlgiCubugu({ h = 12 }: { h?: number }) {
  const [g, setG] = useState(0); const v = useRef(new Animated.Value(0)).current, e = useRef(new Animated.Value(0.4)).current; const var_ = useOlcu((o) => o.algi); const db = (x: number) => Math.max(0, Math.min(1, (20 * Math.log10(Math.max(x, 1e-5)) + 66) / 56)); const tut = useRef(0);
  useEffect(() => dinleOlcu((o) => { tut.current = Math.max(db(o.ham), tut.current * 0.82); v.setValue(o.ham > 0 ? tut.current : 0); if (o.esik) e.setValue(db(o.esik)); }), [v, e]);
  return <View accessible accessibilityLabel={var_ ? 'Konuşma algılandı' : 'Konuşma yok'} onLayout={(x) => setG(x.nativeEvent.layout.width)} style={{ height: h, borderRadius: h / 2, backgroundColor: '#1b2a55', justifyContent: 'center' }}><Animated.View style={{ height: h, borderRadius: h / 2, backgroundColor: var_ ? R.yesil : '#4e76d6', width: v.interpolate({ inputRange: [0, 1], outputRange: [0, g] }) }} />
    <Animated.View style={{ position: 'absolute', top: -3, bottom: -3, width: 3, borderRadius: 2, backgroundColor: R.altin, left: e.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max(0, g - 3)] }) }} /></View>;
});
export const Anahtar = ({ v, h = 22 }: { v: boolean; h?: number }) => <View style={{ width: h * 1.85, height: h, borderRadius: h / 2, padding: 2, backgroundColor: v ? '#19c93a' : '#3a4870', alignItems: v ? 'flex-end' : 'flex-start' }}><View style={{ width: h - 4, height: h - 4, borderRadius: h / 2, backgroundColor: '#fff' }} /></View>;
/** Açık, Kapalı etiketi: dokununca değişir. */
export const Acik = ({ v, h, etiket, on }: { v: boolean; h: number; etiket: string; on: () => void }) => <Pressable accessibilityRole="switch" accessibilityState={{ checked: v }} accessibilityLabel={`${etiket} ${v ? 'açık' : 'kapalı'}`} onPress={on} hitSlop={{ top: 8, bottom: 8, left: 12, right: 8 }} style={({ pressed }) => ({ height: h, borderRadius: h / 2, paddingHorizontal: h * 0.55, justifyContent: 'center', borderWidth: 1.2, borderColor: v ? '#3fe35e' : '#8b97bb', backgroundColor: v ? '#0c6a1e' : '#2a355c', opacity: pressed ? 0.7 : 1 })}><Y s={h * 0.66} w={700} k={v ? '#eafff0' : '#d5dcf2'}>{v ? 'Açık' : 'Kapalı'}</Y></Pressable>;
/** İkon ve yazılı küçük düğme. */
export function Dugme({ n, t, on, s = 12, renk = R.yazi, rozet, kirmizi, style, yan }: { n: IconName; t: string; on: () => void; s?: number; renk?: string; rozet?: number; kirmizi?: boolean; style?: StyleProp<ViewStyle>; yan?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={rozet ? `${t}, ${rozet} yeni` : t} onPress={on} style={({ pressed }) => [{ borderRadius: 11, borderWidth: 1.2, borderColor: kirmizi ? '#ff6b6b' : '#4a74d6', backgroundColor: kirmizi ? '#7c1519' : pressed ? '#16296099' : '#0b1a47', opacity: pressed ? 0.75 : 1, alignItems: 'center', justifyContent: 'center', gap: yan ? 7 : 1, flexDirection: yan ? 'row' : 'column', paddingHorizontal: 4 }, style]}>
    <Icon n={n} s={Math.round(s * 1.55)} k={kirmizi ? '#fff' : renk} /><Y s={s} w={700}>{t}</Y>
    {rozet ? <View pointerEvents="none" style={{ position: 'absolute', top: 2, right: 2, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: R.kirmizi, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><Y s={10} w={700}>{rozet > 99 ? '99+' : rozet}</Y></View> : null}</Pressable>;
}
/** "%20'ye" gibi: sayının son sesine göre yönelme eki. */
export function yuzdeye(n: number) { const e: Record<number, string> = { 0: 'a', 1: 'e', 2: 'ye', 3: 'e', 4: 'e', 5: 'e', 6: 'ya', 7: 'ye', 8: 'e', 9: 'a' }, on: Record<number, string> = { 1: 'a', 2: 'ye', 3: 'a', 4: 'a', 5: 'ye', 6: 'a', 7: 'e', 8: 'e', 9: 'a', 10: 'e' }; return `%${n}'${n && n % 10 === 0 ? on[n / 10] : e[n % 10]}`; }
