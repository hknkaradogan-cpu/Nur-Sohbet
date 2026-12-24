import * as IntentLauncher from 'expo-intent-launcher';
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Image, Keyboard, Linking, Platform, Pressable, View } from 'react-native';
import { apkKur } from './update';
import { c, Icon, Mut, T, useToast } from './ui';

const PAKET = 'com.nurvakti.global'; const SITE = 'https://hknkaradogan-cpu.github.io/Ezanvakti/';
// Çubuk aynı anda birden çok ekranda durabilir; indirme durumu hepsinde ortaktır.
let s = { kurulu: false, pct: null as number | null }; const subs = new Set<() => void>(); const set = (p: Partial<typeof s>) => { s = { ...s, ...p }; subs.forEach((f) => f()); };
const bak = () => { if (Platform.OS === 'android') void IntentLauncher.getApplicationIconAsync(PAKET).then((x) => { if (!!x !== s.kurulu) set({ kurulu: !!x }); }).catch(() => {}); };
/** By-Hkn'in Namaz Vakti uygulamasının tanıtımı: ekranın altında ince çubuk. Dokununca son sürüm iner ve kurulum açılır; kuruluysa uygulama açılır. */
export function NamazVaktiBar() {
  const toast = useToast(); const { kurulu, pct } = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => s, () => s); const [klavye, setKlavye] = useState(false);
  useEffect(() => { bak(); const a = AppState.addEventListener('change', (x) => { if (x === 'active') bak(); }); const g = Keyboard.addListener('keyboardDidShow', () => setKlavye(true)), k = Keyboard.addListener('keyboardDidHide', () => setKlavye(false)); return () => { a.remove(); g.remove(); k.remove(); }; }, []);
  const bas = async () => {
    if (pct !== null) return; if (kurulu) { IntentLauncher.openApplication(PAKET); return; }
    if (Platform.OS !== 'android') { await Linking.openURL(SITE); return; }
    set({ pct: 0 });
    try { const v = (await fetch(`${SITE}version.json?t=${Math.floor(Date.now() / 300000)}`).then((r) => { if (!r.ok) throw new Error('fetch ' + r.status); return r.json(); })) as { code: number; apk: string }; await apkKur(SITE + v.apk, `namaz-vakti-${v.code}.apk`, (x) => set({ pct: x })); }
    catch { toast('Uygulama içinde indirilemedi, indirme sayfası açılıyor.', true); await Linking.openURL(SITE + 'indir.html').catch(() => {}); } finally { set({ pct: null }); }
  };
  if (klavye) return null; // yazı yazarken yer kaplamaz
  return <View style={{ backgroundColor: '#101d3c', borderTopWidth: 1, borderColor: '#2c3c62' }}>
    <Pressable accessibilityRole="button" accessibilityLabel={pct !== null ? `Namaz Vakti iniyor, yüzde ${Math.round(pct * 100)}` : kurulu ? 'Namaz Vakti uygulamasını aç' : 'Namaz Vakti uygulamasını indir'} onPress={() => void bas()} style={{ height: 46, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 }}>
      <Image source={require('../../assets/namaz-vakti.png')} style={{ width: 34, height: 34, borderRadius: 9 }} />
      <View style={{ flex: 1 }}><T w={700} s={13.5} numberOfLines={1}>Namaz Vakti</T><Mut s={11.5} numberOfLines={1}>Ezan sesi, kıble ve vakitler. Ücretsiz.</Mut></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 32, borderRadius: 16, paddingHorizontal: 13, backgroundColor: c.gold }}>{kurulu || pct !== null ? null : <Icon n="download-simple" s={15} k={c.ink} />}<T w={700} s={13} k={c.ink}>{pct !== null ? `%${Math.round(pct * 100)}` : kurulu ? 'Aç' : 'İndir'}</T></View></Pressable>
    {pct !== null ? <View style={{ position: 'absolute', top: 0, left: 0, height: 3, width: `${pct * 100}%`, backgroundColor: c.gold }} /> : null}</View>;
}
