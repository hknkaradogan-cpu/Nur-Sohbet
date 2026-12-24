import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Notifications from 'expo-notifications';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useAuth } from '../shared/auth';
import { AuthScreen, NewPassword } from '../shared/GirisEkrani';
import { Root } from '../shared/Root';
import { tabBar } from '../shared/TabBar';
import { bildirimDinle } from '../shared/bildirim';
import { enableNotifications, UpdateGate } from '../shared/update';
import { c } from '../shared/ui';
import { AnaSayfa } from './AnaSayfa';
import { DuaScreen, DualarimScreen, DualarScreen } from './Dualar';
import { DosyalarimScreen, KanalScreen, MasaScreen, SohbetScreen } from './Kanallar';
import { KuranDinleScreen } from './KuranDinle';
import { AylikScreen, DuaKitabiScreen, EsmaScreen, EzanScreen, GunlerScreen, KibleScreen, RehberScreen, YerScreen } from './Ezan';
import type { Routes } from './nav';
import { DersScreen, OgrenScreen, SurelerScreen } from './Ogren';
import { SureScreen } from './Sure';
import { MiniPlayer } from './parts';
import { CamilerScreen, NamazTakipScreen, RamazanScreen, ZekatScreen } from './Ibadet';
import { BildirimlerScreen, HesapScreen, MetinScreen, ProfilScreen, TesbihScreen } from './Profil';
import { AkisScreen, RadyoScreen } from './Radyo';
import { loadPrefs, setPref, syncProgress, usePrefs } from './store';

/** Açılış: hilal, cami, ardından isim. */
function Intro({ onEnd, lite }: { onEnd: () => void; lite: boolean }) {
  const { width: w, height: h } = useWindowDimensions(); const a = useRef([0, 1, 2].map(() => new Animated.Value(lite ? 1 : 0))).current; const out = useRef(new Animated.Value(1)).current;
  useEffect(() => { Animated.sequence([Animated.stagger(550, a.map((v) => Animated.timing(v, { toValue: 1, duration: lite ? 1 : 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }))), Animated.delay(lite ? 500 : 700), Animated.timing(out, { toValue: 0, duration: 350, useNativeDriver: true })]).start(onEnd); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const s = Math.max(w / 756, h / 1344), W = 756 * s, H = 1344 * s; const parts = [[0, 0.355], [0.355, 0.73], [0.73, 0.86]];
  return <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, opacity: out }]}><Pressable accessibilityLabel="Geç" onPress={onEnd} style={{ flex: 1 }}>
    <View style={{ position: 'absolute', left: (w - W) / 2, top: (h - H) / 2, width: W, height: H }}>{parts.map(([t, b], i) => <Animated.View key={i} style={{ position: 'absolute', top: t * H, width: W, height: (b - t) * H, overflow: 'hidden', opacity: a[i] }}><Image source={require('../../assets/splash-full.jpg')} style={{ width: W, height: H, marginTop: -t * H }} /></Animated.View>)}</View></Pressable></Animated.View>;
}
const Tab = createBottomTabNavigator(); const Stack = createNativeStackNavigator<Routes>();
const Bar = tabBar({ 'Ana Sayfa': 'house', Radyo: 'radio', Sohbet: 'chats-circle', "Kur'an": 'headphones', Öğren: 'graduation-cap', Profil: 'user' }, (s) => <MiniPlayer sekme={s} />);
const Tabs = () => <Tab.Navigator tabBar={(p) => <Bar {...p} />} screenOptions={{ headerShown: false }}><Tab.Screen name="Ana Sayfa" component={AnaSayfa} /><Tab.Screen name="Radyo" component={RadyoScreen} /><Tab.Screen name="Sohbet" component={SohbetScreen} /><Tab.Screen name="Kur'an" component={KuranDinleScreen} /><Tab.Screen name="Öğren" component={OgrenScreen} /><Tab.Screen name="Profil" component={ProfilScreen} /></Tab.Navigator>;
function Giris() { const nav = useNavigation(); const r = useRoute<RouteProp<Routes, 'Giris'>>(); const { session } = useAuth(); useEffect(() => { if (session && nav.canGoBack()) nav.goBack(); }, [session, nav]); return <AuthScreen back={nav.goBack} reason={r.params?.reason} />; }
function Main() {
  const a = useAuth(); const p = usePrefs(); const [intro, setIntro] = useState(true); const uid = a.session?.user.id;
  useEffect(() => { void loadPrefs(); }, []);
  useEffect(() => { if (uid && p.ready) { setPref({ seen: true }); void syncProgress(uid).catch(() => {}); } }, [uid, p.ready]);
  useEffect(() => { void enableNotifications(false); return uid ? bildirimDinle(uid) : undefined; }, [uid]);
  // Telefona düşen habere dokununca ilgili kanal açılır
  const son = Platform.OS === 'web' ? null : Notifications.useLastNotificationResponse(); const nav = useNavigation<{ navigate: (n: string, x?: object) => void }>(); const acilan = useRef<string | null>(null);
  useEffect(() => { const i = son?.notification.request; const d = i?.content.data as { bid?: number; kanal?: string } | undefined; if (!uid || !p.ready || !i || !d?.bid || acilan.current === i.identifier) return; acilan.current = i.identifier; if (d.kanal) nav.navigate('Kanal', { id: d.kanal }); else nav.navigate('Bildirimler'); }, [son, uid, p.ready, nav]);
  if (!p.ready || !a.ready) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return <>{a.recovering ? <NewPassword /> : !a.session && !p.seen ? <AuthScreen onGuest={() => setPref({ seen: true })} /> :
    <Stack.Navigator screenOptions={{ headerShown: false, animation: p.lite ? 'none' : 'default', contentStyle: { backgroundColor: c.bg } }}>
      <Stack.Screen name="Sekmeler" component={Tabs} /><Stack.Screen name="Giris" component={Giris} options={{ presentation: 'modal' }} /><Stack.Screen name="Namaz" component={EzanScreen} /><Stack.Screen name="Yer" component={YerScreen} /><Stack.Screen name="Aylik" component={AylikScreen} /><Stack.Screen name="Kible" component={KibleScreen} /><Stack.Screen name="Gunler" component={GunlerScreen} /><Stack.Screen name="DuaKitabi" component={DuaKitabiScreen} /><Stack.Screen name="Esma" component={EsmaScreen} /><Stack.Screen name="Rehber" component={RehberScreen} /><Stack.Screen name="NamazTakip" component={NamazTakipScreen} /><Stack.Screen name="Ramazan" component={RamazanScreen} /><Stack.Screen name="Zekat" component={ZekatScreen} /><Stack.Screen name="Camiler" component={CamilerScreen} /><Stack.Screen name="Tesbih" component={TesbihScreen} /><Stack.Screen name="Ders" component={DersScreen} /><Stack.Screen name="Sureler" component={SurelerScreen} /><Stack.Screen name="Sure" component={SureScreen} /><Stack.Screen name="Akis" component={AkisScreen} /><Stack.Screen name="Dualarim" component={DualarimScreen} /><Stack.Screen name="Dua" component={DuaScreen} /><Stack.Screen name="Hesap" component={HesapScreen} /><Stack.Screen name="Metin" component={MetinScreen} /><Stack.Screen name="Bildirimler" component={BildirimlerScreen} /><Stack.Screen name="Dualar" component={DualarScreen} /><Stack.Screen name="Kanal" component={KanalScreen} /><Stack.Screen name="Masa" component={MasaScreen} /><Stack.Screen name="Dosyalarim" component={DosyalarimScreen} />
    </Stack.Navigator>}{intro ? <Intro lite={p.lite} onEnd={() => setIntro(false)} /> : null}</>;
}
export default function App() { return <Root><UpdateGate><Main /></UpdateGate></Root>; }
