import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
/** Namaz ve oruç takibi. Yalnızca telefonda durur, sunucuya gönderilmez. */
export type Kayit = { hazir: boolean; kil: Record<string, number>; kaza: Record<string, number>; oruc: Record<string, 1 | 2> };
let s: Kayit = { hazir: false, kil: {}, kaza: {}, oruc: {} }; let okunuyor = false; const f = new Set<() => void>(); const duyur = () => f.forEach((x) => x());
const oku = () => { if (okunuyor) return; okunuyor = true; void AsyncStorage.getItem('ibadet').then((x) => { s = { ...s, ...(x ? JSON.parse(x) : {}), hazir: true }; }).catch(() => { s = { ...s, hazir: true }; }).then(duyur); };
export const kayitYaz = (p: Partial<Omit<Kayit, 'hazir'>>) => { if (!s.hazir) return; s = { ...s, ...p }; duyur(); const { hazir: _h, ...r } = s; void AsyncStorage.setItem('ibadet', JSON.stringify(r)).catch(() => {}); };
export const kazaDegis = (k: string, n: number) => kayitYaz({ kaza: { ...s.kaza, [k]: Math.max(0, (s.kaza[k] ?? 0) + n) } });
export const useKayit = () => useSyncExternalStore((x) => { f.add(x); oku(); return () => f.delete(x); }, () => s, () => s);
