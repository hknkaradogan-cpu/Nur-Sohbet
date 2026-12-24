import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { db } from '../shared/api';
import { EZAN_ILK, ezanKur, type EzanAyar } from './ezan/ezan';
import { trYer, turkiye } from './ezan/yerler';
import { ISTANBUL, type Yer } from './vakit';
type S = { ready: boolean; yer: Yer; ezan: EzanAyar; seen: boolean; lite: boolean; progress: Record<string, number>; last: { s: number; a: number } | null; tesbih: number; blocked: string[]; meal: boolean; boyut: number; otoBaslat: boolean };
let s: S = { ready: false, yer: ISTANBUL, ezan: EZAN_ILK, seen: false, lite: false, progress: {}, last: null, tesbih: 0, blocked: [], meal: true, boyut: 28, otoBaslat: false };
const f = new Set<() => void>();
export const setPref = (p: Partial<S>) => { s = { ...s, ...p }; f.forEach((x) => x()); const { ready: _r, ...rest } = s; void AsyncStorage.setItem('tercih', JSON.stringify(rest)).catch(() => {}); if (p.yer || p.ezan) void ezanKur(s.yer, s.ezan).catch(() => {}); };
export const usePrefs = () => useSyncExternalStore((x) => { f.add(x); return () => f.delete(x); }, () => s, () => s);
export const loadPrefs = () => AsyncStorage.getItem('tercih').then((x) => { s = { ...s, ...(x ? JSON.parse(x) : {}), ready: true }; const eski = (s as { city?: string }).city; if (eski && x && !JSON.parse(x).yer) { const y = turkiye().find((t) => t.ad === eski); if (y) s.yer = trYer(y); } s.ezan = { ...EZAN_ILK, ...s.ezan, vakitler: { ...EZAN_ILK.vakitler, ...s.ezan.vakitler } }; void ezanKur(s.yer, s.ezan).catch(() => {}); }).catch(() => { s = { ...s, ready: true }; }).then(() => f.forEach((x) => x()));
/** Üye girişinde bulut ile telefondaki ilerlemeyi birleştirir (yüksek puan kalır). */
export async function syncProgress(uid: string) {
  const { data } = await db.from('learning_progress').select('lesson_key,score'); if (!data) return;
  const m = { ...s.progress }; for (const r of data) m[r.lesson_key] = Math.max(m[r.lesson_key] ?? 0, r.score);
  setPref({ progress: m });
  const up = Object.entries(m).filter(([k, v]) => data.find((r) => r.lesson_key === k)?.score !== v).map(([lesson_key, score]) => ({ user_id: uid, lesson_key, score }));
  if (up.length) await db.from('learning_progress').upsert(up);
  const b = await db.from('blocked_users').select('blocked_id'); if (b.data) setPref({ blocked: b.data.map((x) => x.blocked_id) });
}
export async function saveScore(key: string, score: number, uid?: string) {
  if ((s.progress[key] ?? -1) >= score) return; setPref({ progress: { ...s.progress, [key]: score } });
  if (uid) await db.from('learning_progress').upsert({ user_id: uid, lesson_key: key, score });
}
