import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Easing, ImageBackground, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text as RNText, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { ICONS, type IconName } from './icons';

export const c = { bg: '#0a1530', card: '#14234a', card2: '#0f1c3b', line: '#2c3c62', gold: '#dcb35a', goldL: '#f6dd9a', ink: '#14203c', text: '#f3f1ea', mut: '#aab4c8', red: '#e0604f', green: '#5fcf8d' };
export const trUp = (s: string) => s.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();
const W = { 400: 'Figtree_400Regular', 500: 'Figtree_500Medium', 600: 'Figtree_600SemiBold', 700: 'Figtree_700Bold' } as const;

export function T({ w = 400, s = 15, k = c.text, style, ...p }: TextProps & { w?: keyof typeof W; s?: number; k?: string }) {
  return <RNText {...p} style={[{ fontFamily: W[w], fontSize: s, lineHeight: Math.round(s * 1.42), color: k }, style]} />;
}
export const Mut = (p: TextProps & { s?: number }) => <T k={c.mut} s={13} {...p} />;
export const H = ({ children, s = 21, style, satir }: { children: string; s?: number; style?: StyleProp<TextStyle>; satir?: number }) => (
  <RNText numberOfLines={satir} accessibilityRole="header" accessibilityLabel={children} style={[{ fontFamily: 'Cinzel_700Bold', fontSize: s, lineHeight: Math.round(s * 1.3), color: c.gold }, style]}>{trUp(children)}</RNText>
);
export const Ar = ({ children, s = 26, style }: { children: string; s?: number; style?: StyleProp<TextStyle> }) => (
  <RNText style={[{ fontFamily: 'AmiriQuran_400Regular', fontSize: s, lineHeight: Math.round(s * 2.35), paddingTop: Math.round(s * 0.06), paddingBottom: Math.round(s * 0.45), marginBottom: -Math.round(s * 0.18), color: c.text, writingDirection: 'rtl', textAlign: 'right' }, style]}>{children}</RNText>
);
export const Icon = ({ n, s = 22, k = c.text }: { n: IconName; s?: number; k?: string }) => <Svg width={s} height={s} viewBox="0 0 256 256"><Path d={ICONS[n]} fill={k} /></Svg>;

export const Row = ({ children, style, gap = 10 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
export const Between = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, style]}>{children}</View>;

export function Card({ children, gold, style, onPress }: { children: React.ReactNode; gold?: boolean; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const inner = <LinearGradient colors={['#1a2c55', '#101d3c']} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={[{ borderRadius: 16, borderWidth: 1, borderColor: gold ? '#a9853f' : c.line, padding: 14 }, style]}>{children}</LinearGradient>;
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>{inner}</Pressable> : inner;
}
type BtnP = { title: string; onPress?: () => unknown; kind?: 'gold' | 'line' | 'text' | 'red'; icon?: IconName; small?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> };
export function Btn({ title, onPress, kind = 'gold', icon, small, disabled, style }: BtnP) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const run = async () => { if (busy || !onPress) return; const r = onPress(); if (r instanceof Promise) { setBusy(true); try { await r; } catch (e) { toast(errText(e), true); } finally { setBusy(false); } } };
  const k = kind === 'gold' ? c.ink : kind === 'text' ? c.goldL : c.text;
  const body = <Row gap={8} style={{ justifyContent: 'center', height: small ? 40 : 50, paddingHorizontal: small ? 14 : 18 }}>
    {busy ? <ActivityIndicator color={k} /> : icon ? <Icon n={icon} k={k} s={small ? 17 : 20} /> : null}
    <T w={700} s={small ? 14 : 16} k={k} numberOfLines={1}>{title}</T></Row>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: !!disabled, busy }} disabled={disabled || busy} onPress={run}
      style={({ pressed }) => [{ borderRadius: small ? 12 : 14, overflow: 'hidden', opacity: disabled ? 0.45 : pressed ? 0.8 : 1, minWidth: 44 }, kind === 'line' && { backgroundColor: '#15254a', borderWidth: 1, borderColor: '#4a5a80' }, kind === 'red' && { backgroundColor: '#8f2f27' }, style]}>
      {kind === 'gold' ? <LinearGradient colors={['#f3d88e', '#d3a748']}>{body}</LinearGradient> : body}
    </Pressable>
  );
}
export function IconBtn({ n, onPress, label, s = 22, k = c.goldL, disabled }: { n: IconName; onPress: () => void; label: string; s?: number; k?: string; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} hitSlop={6} style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : pressed ? 0.6 : 1 })}><Icon n={n} s={s} k={k} /></Pressable>;
}
export function Pill({ title, on, onPress, dot }: { title: string; on?: boolean; onPress?: () => void; dot?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress} style={{ minHeight: 40, paddingHorizontal: 15, borderRadius: 20, borderWidth: 1, borderColor: on ? c.gold : '#3a4a72', backgroundColor: on ? c.gold : '#12203f', flexDirection: 'row', alignItems: 'center', gap: 7 }}>
    {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: on ? '#a3271d' : c.red }} /> : null}<T s={14} w={on ? 700 : 500} k={on ? c.ink : c.text}>{title}</T></Pressable>;
}
export function Field({ icon, style, ...p }: TextInputProps & { icon?: IconName }) {
  const [show, setShow] = useState(false);
  return <View style={[{ flexDirection: 'row', alignItems: p.multiline ? 'flex-start' : 'center', gap: 10, minHeight: 50, borderRadius: 13, borderWidth: 1, borderColor: '#3a4a72', backgroundColor: '#0e1b3a', paddingHorizontal: 14 }, p.multiline && { paddingVertical: 8 }, style]}>
    {icon ? <Icon n={icon} k={c.gold} s={19} /> : null}
    <TextInput placeholderTextColor="#8390ab" accessibilityLabel={p.placeholder} {...p} secureTextEntry={p.secureTextEntry && !show}
      style={[{ flex: 1, color: c.text, fontFamily: W[400], fontSize: 16, paddingVertical: 10, minWidth: 0 }, p.multiline && { minHeight: 90, textAlignVertical: 'top' }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
    {p.secureTextEntry ? <IconBtn n={show ? 'eye-slash' : 'eye'} k={c.mut} s={20} label={show ? 'Şifreyi gizle' : 'Şifreyi göster'} onPress={() => setShow(!show)} /> : null}
  </View>;
}
export function Toggle({ title, sub, value, onChange }: { title: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  return <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} accessibilityLabel={title} onPress={() => onChange(!value)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48 }}>
    <View style={{ flex: 1 }}><T w={600}>{title}</T>{sub ? <Mut>{sub}</Mut> : null}</View>
    <View style={{ width: 48, height: 28, borderRadius: 14, backgroundColor: value ? '#d3a748' : '#33415f', padding: 3, alignItems: value ? 'flex-end' : 'flex-start' }}><View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' }} /></View>
  </Pressable>;
}
export const Live = ({ text = 'CANLI' }: { text?: string }) => <View style={{ backgroundColor: '#b93227', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}><T w={700} s={11} k="#fff">{text}</T></View>;

/** Alt sekme çubuğu olmayan ekranlarda telefonun gezinme tuşları için boşluk. Klavye açıkken gerekmez. */
function useAltBosluk() {
  const tab = useContext(BottomTabBarHeightContext); const i = useSafeAreaInsets(); const [kb, setKb] = useState(false);
  useEffect(() => { const a = Keyboard.addListener('keyboardDidShow', () => setKb(true)), b = Keyboard.addListener('keyboardDidHide', () => setKb(false)); return () => { a.remove(); b.remove(); }; }, []);
  return tab === undefined && !kb ? i.bottom : 0;
}
export function Screen({ children, title, back, right, onRefresh, scroll = true, footer, pad = true }: { children: React.ReactNode; title?: string; back?: () => void; right?: React.ReactNode; onRefresh?: () => Promise<unknown>; scroll?: boolean; footer?: React.ReactNode; pad?: boolean }) {
  const i = useSafeAreaInsets(); const alt = useAltBosluk(); const [r, setR] = useState(false);
  const head = title || back ? <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: back ? 6 : 18 }}>
    {back ? <IconBtn n="caret-left" label="Geri" onPress={back} /> : null}<View style={{ flex: 1 }}>{title ? <H s={title.length > 17 ? 16 : 21} satir={2}>{title}</H> : null}</View>{right}</View> : null;
  return <ImageBackground source={require('../../assets/bg.jpg')} resizeMode="cover" imageStyle={{ width: '100%', height: '100%' }} style={{ flex: 1, backgroundColor: c.bg }}>
    <KeyboardAvoidingView style={{ flex: 1, paddingTop: i.top, paddingBottom: alt }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' }}>{head}
        {scroll ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: pad ? 18 : 0, paddingTop: 6, paddingBottom: 28, gap: 13 }}
          refreshControl={onRefresh ? <RefreshControl refreshing={r} tintColor={c.gold} colors={[c.gold]} progressBackgroundColor={c.card} onRefresh={async () => { setR(true); try { await onRefresh(); } finally { setR(false); } }} /> : undefined}>{children}</ScrollView> : <View style={{ flex: 1, paddingHorizontal: pad ? 18 : 0 }}>{children}</View>}
        {footer}</View></KeyboardAvoidingView></ImageBackground>;
}
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const i = useSafeAreaInsets();
  return <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable accessibilityLabel="Kapat" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: '#050a18cc' }]} />
      <View style={{ backgroundColor: '#101d3c', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, borderColor: '#a9853f', maxHeight: '88%', width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        <Between style={{ paddingLeft: 20, paddingRight: 8, paddingTop: 8 }}><H s={18}>{title}</H><IconBtn n="x" label="Kapat" onPress={onClose} /></Between>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingTop: 6, paddingBottom: 22 + i.bottom, gap: 12 }}>{children}</ScrollView>
      </View></KeyboardAvoidingView><ToastKutu /></Modal>;
}
export const Loading = () => <View style={{ padding: 40, alignItems: 'center' }}><ActivityIndicator color={c.gold} size="large" /></View>;
export const Empty = ({ icon, title, sub, action }: { icon: IconName; title: string; sub?: string; action?: React.ReactNode }) => (
  <View style={{ alignItems: 'center', padding: 26, gap: 8 }}><Icon n={icon} s={36} k="#8d7a4a" /><T w={600} style={{ textAlign: 'center' }}>{title}</T>{sub ? <Mut style={{ textAlign: 'center' }}>{sub}</Mut> : null}{action}</View>
);

/** Yalnızca gerçekten ses varken hareket eden dalga. */
export const Wave = React.memo(function Wave({ on, n = 30, h = 42 }: { on: boolean; n?: number; h?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (!on) { v.stopAnimation(); Animated.timing(v, { toValue: 0, duration: 250, useNativeDriver: true }).start(); return; }
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 2400, easing: Easing.linear, useNativeDriver: true })); v.setValue(0); a.start(); return () => a.stop(); }, [on, v]);
  return <View accessible={false} style={{ height: h, flexDirection: 'row', alignItems: 'center', gap: 3 }}>{Array.from({ length: n }, (_, i) => {
    const pk = 0.25 + 0.75 * Math.sin((Math.PI * (i + 0.5)) / n * 3) ** 2; const f = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    return <Animated.View key={i} style={{ flex: 1, height: h, borderRadius: 2, backgroundColor: c.gold, transform: [{ scaleY: v.interpolate({ inputRange: f.map((x) => x / 8), outputRange: f.map((x) => (x % 8 === 0 && !on ? 0.08 : 0.1 + 0.85 * pk * Math.abs(Math.sin(x * Math.PI / 4 * (1 + (i % 3)) + i * 1.7))))  }) }] }} />; })}</View>;
});

const errText = (e: unknown) => (require('./api') as typeof import('./api')).hata(e);
const TC = createContext<(m: string, bad?: boolean) => void>(() => {}); const TM = createContext<{ t: string; bad?: boolean; kapat: () => void } | null>(null);
export const useToast = () => useContext(TC);
/** Uyarı kutusu. Açık pencere (Sheet) ayrı bir katman olduğu için orada da çizilir, yoksa pencerenin arkasında kalır. */
function ToastKutu() {
  const m = useContext(TM); const i = useSafeAreaInsets(); if (!m) return null;
  return <Pressable accessibilityRole="alert" onPress={m.kapat} style={{ position: 'absolute', top: i.top + 54, left: 14, right: 14, maxWidth: 720, alignSelf: 'center', zIndex: 99, elevation: 12, backgroundColor: '#f3e4b8', borderRadius: 14, padding: 13, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
    <Icon n={m.bad ? 'warning-circle' : 'check-circle'} k={m.bad ? '#a3271d' : '#7a5a1c'} /><T w={600} k="#17233f" s={14} style={{ flex: 1 }}>{m.t}</T></Pressable>;
}
export function ToastHost({ children }: { children: React.ReactNode }) {
  const [m, setM] = useState<{ t: string; bad?: boolean } | null>(null); const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = useCallback((s: string, bad?: boolean) => { setM({ t: s, bad }); clearTimeout(t.current); t.current = setTimeout(() => setM(null), 4200); }, []);
  const v = useMemo(() => (m ? { ...m, kapat: () => setM(null) } : null), [m]);
  return <TC.Provider value={show}><TM.Provider value={v}>{children}<ToastKutu /></TM.Provider></TC.Provider>;
}
export const ago = (d: string) => { const s = (Date.now() - Date.parse(d)) / 1000; return s < 60 ? 'şimdi' : s < 3600 ? `${Math.floor(s / 60)} dk` : s < 86400 ? `${Math.floor(s / 3600)} sa` : s < 604800 ? `${Math.floor(s / 86400)} gün` : new Date(d).toLocaleDateString('tr-TR'); };
export const mmss = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600); return `${h ? h + ':' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
