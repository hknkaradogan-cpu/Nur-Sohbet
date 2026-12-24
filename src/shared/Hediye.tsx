import React from 'react';
import { Pressable, View } from 'react-native';
import { hata, rpc } from './api';
import { Mut, Sheet, T, useToast } from './ui';
/** Sohbette gönderilen ücretsiz hediyeler. Liste sunucudakiyle aynıdır, başka metin kabul edilmez. */
export const HEDIYELER = [['Gül', '🌹'], ['Tesbih', '📿'], ['Kandil', '🪔'], ['Hilal', '🌙'], ['Dua', '🤲'], ['Kalp', '💛']] as const;
/** gelen: bu yayında gelen hediyelerin sayısı (yayıncı görür). */
export function HediyeSheet({ open, onClose, kanal, gelen }: { open: boolean; onClose: () => void; kanal: string; gelen?: Record<string, number> }) {
  const toast = useToast(); const l = Object.entries(gelen ?? {});
  return <Sheet open={open} onClose={onClose} title="Hediye">{gelen ? <><T w={700}>{l.length ? 'Bu yayında gelenler' : 'Bu yayında henüz hediye gelmedi'}</T>{l.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>{l.map(([a, n]) => <T key={a} s={17} w={600}>{a} × {n}</T>)}</View> : null}</> : null}
    <Mut>Sohbette herkese görünür. Ücretsizdir.</Mut><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{HEDIYELER.map(([a, e]) => <Pressable key={a} accessibilityRole="button" accessibilityLabel={`${a} gönder`} onPress={() => { onClose(); rpc('radio_send', { p_channel: kanal, p_body: `${a} ${e}`, p_kind: 'hediye' }).then(() => toast(`${a} gönderildi ${e}`)).catch((x) => toast(hata(x), true)); }} style={({ pressed }) => ({ width: '30.5%', height: 92, borderRadius: 14, borderWidth: 1, borderColor: '#a9853f', backgroundColor: pressed ? '#2a3a6b' : '#15254a', alignItems: 'center', justifyContent: 'center', gap: 4 })}><T s={34} style={{ lineHeight: 44 }}>{e}</T><T w={600} s={14}>{a}</T></Pressable>)}</View></Sheet>;
}
