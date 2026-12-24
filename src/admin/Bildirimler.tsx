import { useNavigation } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import React, { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { bildirimYukle, okundu, sessizler, sessizYaz, useBildirim, type Bil } from '../shared/bildirim';
import type { IconName } from '../shared/icons';
import { enableNotifications } from '../shared/update';
import { ago, Btn, c, Card, Empty, H, Icon, IconBtn, Loading, Mut, Row, Screen, T, Toggle, useToast } from '../shared/ui';
import { KanalAc } from './Kanallar';
import { UyeDetay } from './Uyeler';

const SIMGE: Record<string, IconName> = { ekip_uye: 'user', ekip_kanal: 'chats-circle', ekip_yayin: 'broadcast', yetki: 'shield-check' };
/** Bütün yönetici sekmelerinde sağ üstte: okunmamış haber sayısı. */
export function Zil() {
  const nav = useNavigation<{ navigate: (n: string) => void }>(); const { yeni } = useBildirim();
  return <View><IconBtn n="bell" label={yeni ? `Bildirimler, ${yeni} yeni` : 'Bildirimler'} onPress={() => nav.navigate('Bildirimler')} />{yeni ? <View pointerEvents="none" style={{ position: 'absolute', top: 3, right: 2, minWidth: 19, height: 19, borderRadius: 10, backgroundColor: '#b93227', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><T s={11} w={700} k="#fff">{yeni > 99 ? '99+' : yeni}</T></View> : null}</View>;
}
let hedef: Bil['data'] = null; const hs = new Set<() => void>();
export const hedefAc = (d: Bil['data']) => { hedef = d; hs.forEach((f) => f()); };
export function BildirimlerScreen() {
  const b = useBildirim(); const toast = useToast(); const [ac, setAc] = useState<Bil['data']>(null); const [kapali, setKapali] = useState<string[]>([]);
  useEffect(() => { void sessizler().then(setKapali); const f = () => { if (hedef) { setAc(hedef); hedef = null; } }; f(); hs.add(f); return () => { hs.delete(f); }; }, []);
  useEffect(() => { const t = setTimeout(okundu, 1500); return () => clearTimeout(t); }, [b.yeni]);
  if (ac?.kanal) return <KanalAc id={ac.kanal} back={() => setAc(null)} />; if (ac?.uye) return <UyeDetay id={ac.uye} back={() => setAc(null)} />;
  const A = ({ k, t }: { k: string; t: string }) => <Toggle title={t} value={!kapali.includes(k)} onChange={(v) => { const y = v ? kapali.filter((x) => x !== k) : [...kapali, k]; setKapali(y); void sessizYaz(y); }} />;
  return <Screen title="Bildirimler" onRefresh={bildirimYukle}>{!b.loaded ? <Loading /> : !b.list.length ? <Empty icon="bell" title={b.error ? 'Haberler yüklenemedi' : 'Henüz haber yok'} sub={b.error ? 'Bağlantını kontrol et.' : 'Biri üye olunca, kanal kurunca ya da yayın açınca burada görürsün.'} /> :
    b.list.map((x) => <Card key={x.id} gold={!x.read_at} onPress={x.data?.uye || x.data?.kanal ? () => setAc(x.data) : undefined}><Row gap={12}><View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#1d2f5a', alignItems: 'center', justifyContent: 'center' }}><Icon n={SIMGE[x.type] ?? 'bell'} k={c.goldL} s={20} /></View><View style={{ flex: 1 }}><T w={700}>{x.title}</T>{x.body ? <Mut>{x.body}</Mut> : null}</View><Mut s={12}>{ago(x.created_at)}</Mut></Row></Card>)}
    {Platform.OS === 'web' ? null : <><H s={17}>Telefona düşsün</H><Card style={{ paddingVertical: 4 }}><A k="ekip_uye" t="Yeni üye" /><A k="ekip_kanal" t="Yeni kanal" /><A k="ekip_yayin" t="Üye yayına başladı" /></Card>
      <Btn small kind="line" icon="bell" title="Deneme bildirimi gönder" onPress={async () => { if (!(await enableNotifications())) return toast('Bildirim izni kapalı. Telefon ayarlarından Nur Dini Sohbet Yönetici için aç.', true); await Notifications.scheduleNotificationAsync({ content: { title: 'Deneme bildirimi', body: 'Haberler telefonuna böyle düşecek.' }, trigger: Platform.OS === 'android' ? { channelId: 'haber' } : null }); }} />
      <Mut>Uygulama açıkken ya da arkadayken hemen gelir. Tamamen kapalıysa Android yaklaşık 15 dakikada bir denetler.</Mut></>}</Screen>;
}
