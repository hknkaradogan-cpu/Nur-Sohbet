import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import React, { useState } from 'react';
import { View } from 'react-native';
import { rpc } from '../shared/api';
import { useAuth } from '../shared/auth';
import { AuthScreen, NewPassword } from '../shared/GirisEkrani';
import { Root } from '../shared/Root';
import { tabBar } from '../shared/TabBar';
import { UpdateGate } from '../shared/update';
import { Btn, c, Card, Field, Icon, Loading, Mut, Screen, T, useToast } from '../shared/ui';
import { ArsivScreen } from '../shared/yayin/Arsiv';
import { MeProvider, useMe } from './ctx';
import { KanallarScreen } from './Kanallar';
import { DuaYonetim, SohbetYonetim } from './Moderasyon';
import { UyelerScreen } from './Uyeler';
import { YayinScreen } from './Yayin';
import { DahaScreen } from './Yonetim';
const Tab = createBottomTabNavigator();
const Bar = tabBar({ Yayın: 'broadcast', Kanallar: 'radio', Üyeler: 'users-three', Arşiv: 'music-notes', Dualar: 'hands-praying', Sohbet: 'chats-circle', Yönetim: 'gear-six' });
function Bekle() {
  const { me, reload } = useMe(); const a = useAuth(); const toast = useToast(); const [n, setN] = useState('');
  return <Screen title="Ekip yetkisi"><Card gold style={{ gap: 11, padding: 18 }}><Icon n="shield-check" s={34} k={c.gold} /><T w={700} s={18}>{me?.applied ? 'Başvurun alındı' : 'Hesabın hazır, yetkin yok'}</T><T>{me?.applied ? 'Baş yönetici onaylayınca bu uygulama açılacak.' : 'Bu uygulama yayın ekibi içindir. Ekibe katılmak için başvuru gönderebilirsin.'}</T><Mut>{a.session?.user.email}</Mut>
    {me?.applied ? null : <><Field multiline placeholder="Kendini kısaca tanıt" value={n} onChangeText={setN} maxLength={300} /><Btn title="Başvuru gönder" onPress={async () => { await rpc('staff_apply', { p_note: n }); await reload(); toast('Başvurun gönderildi.'); }} /></>}</Card><Btn kind="line" icon="arrow-clockwise" title="Yetkimi yenile" onPress={reload} /><Btn kind="text" title="Çıkış yap" onPress={a.signOut} /></Screen>;
}
function Main() {
  const a = useAuth(); const { me, error, reload } = useMe();
  if (!a.ready) return <View style={{ flex: 1, backgroundColor: c.bg }} />; if (a.recovering) return <NewPassword />; if (!a.session) return <AuthScreen />;
  if (!me) return <Screen title="Nur Sohbet">{error ? <><T>{error}</T><Btn title="Tekrar dene" onPress={reload} /><Btn kind="text" title="Çıkış yap" onPress={a.signOut} /></> : <Loading />}</Screen>;
  if (me.rank < 1) return <Bekle />;
  return <Tab.Navigator tabBar={(p) => <Bar {...p} />} screenOptions={{ headerShown: false }}>{me.rank >= 2 ? <Tab.Screen name="Yayın" component={YayinScreen} /> : null}{me.rank >= 3 ? <><Tab.Screen name="Kanallar" component={KanallarScreen} /><Tab.Screen name="Üyeler" component={UyelerScreen} /></> : null}{me.rank === 2 ? <Tab.Screen name="Arşiv">{() => <ArsivScreen rank={me.rank} />}</Tab.Screen> : null}{me.rank < 3 ? <Tab.Screen name="Dualar">{() => <DuaYonetim />}</Tab.Screen> : null}<Tab.Screen name="Sohbet" component={SohbetYonetim} /><Tab.Screen name="Yönetim" component={DahaScreen} /></Tab.Navigator>;
}
export default function App() { return <Root><MeProvider><UpdateGate><Main /></UpdateGate></MeProvider></Root>; }
