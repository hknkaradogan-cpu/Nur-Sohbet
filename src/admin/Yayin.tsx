import React, { useSyncExternalStore } from 'react';
import { ScrollView } from 'react-native';
import { onAir, useRadio, type Channel } from '../shared/radio';
import { Empty, Loading, Pill, Screen } from '../shared/ui';
import { Masa } from '../shared/yayin/Masa';
import { Zil } from './Bildirimler';
import { useMe } from './ctx';
let pick: string | null = null; const ps = new Set<() => void>(); // seçili kanal bütün sekmelerde ortak
export const setKanal = (id: string) => { pick = id; ps.forEach((f) => f()); };
export function useKanal() { const id = useSyncExternalStore((f) => { ps.add(f); return () => ps.delete(f); }, () => pick, () => pick); const r = useRadio(); const { me } = useMe(); const list = r.channels.filter((x) => me?.channels.includes(x.id)); return { list, ch: list.find((x) => x.id === id) ?? list[0] ?? null, loaded: r.loaded, failed: r.failed }; }
export const KanalSec = ({ list, ch }: { list: Channel[]; ch: Channel | null }) => <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}>{list.map((x) => <Pill key={x.id} title={x.name} on={x.id === ch?.id} dot={onAir(x)} onPress={() => setKanal(x.id)} />)}</ScrollView>;
export function YayinScreen() {
  const { list, ch, loaded, failed } = useKanal();
  if (!loaded) return <Screen title="Yayın masası"><Loading /></Screen>;
  if (!ch) return <Screen title="Yayın masası"><Empty icon="broadcast" title={failed ? 'Sunucuya ulaşılamadı' : 'Yayın yetkin olan kanal yok'} sub={failed ? undefined : 'Baş yöneticiden sana kanal atamasını iste.'} /></Screen>;
  return <Masa key={ch.id} ch={ch} staff sag={<Zil />} ust={<KanalSec list={list} ch={ch} />} />;
}
