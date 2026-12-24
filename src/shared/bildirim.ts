import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { db, q } from './api';

export type Bil = { id: number; type: string; title: string; body: string | null; data: { uye?: string; kanal?: string } | null; read_at: string | null; created_at: string };
type S = { list: Bil[]; yeni: number; loaded: boolean; error: boolean };
const BOS: S = { list: [], yeni: 0, loaded: false, error: false };
let s = BOS; const subs = new Set<() => void>(); const set = (p: Partial<S>) => { s = { ...s, ...p }; subs.forEach((f) => f()); };
export const useBildirim = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => s, () => s);

/** Telefona düşmesi istenmeyen haber türleri; listede yine görünürler. */
export const sessizler = async (): Promise<string[]> => JSON.parse((await AsyncStorage.getItem('sessiz-bildirim')) ?? '[]');
export const sessizYaz = (x: string[]) => AsyncStorage.setItem('sessiz-bildirim', JSON.stringify(x));
export async function kanallariKur() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', { name: 'Nur Dini Sohbet', importance: Notifications.AndroidImportance.DEFAULT });
  await Notifications.setNotificationChannelAsync('haber', { name: 'Haberler', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 250, 150, 250] });
}
/** Yeni haberi mesaj gibi telefonun üstünden düşürür. Aynı haber iki kez gösterilmez; uygulama açılırken bekleyen eski haberler ekranı kapatmaz, zildeki sayı yeter. */
export async function goster(rows: Bil[], acikken = false) {
  if (Platform.OS === 'web' || !rows.length) return;
  const son = await AsyncStorage.getItem('son-bildirim'); const enYeni = Math.max(...rows.map((r) => r.id));
  if (son === null) { await AsyncStorage.setItem('son-bildirim', String(enYeni)); return; } // ilk açılışta eski haberler tek tek düşmesin
  const yeni = rows.filter((r) => r.id > Number(son) && !r.read_at).sort((a, b) => a.id - b.id); if (!yeni.length) return;
  await AsyncStorage.setItem('son-bildirim', String(enYeni)); const kapali = await sessizler();
  for (const n of yeni.filter((x) => !kapali.includes(x.type) && (!acikken || Date.now() - Date.parse(x.created_at) < 90000)).slice(-5)) await Notifications.scheduleNotificationAsync({ content: { title: n.title, body: n.body ?? '', data: { bid: n.id, ...(n.data ?? {}) } }, trigger: Platform.OS === 'android' ? { channelId: 'haber' } : null });
}
export const yeniHaberler = async () => q<Bil[]>(db.from('notifications').select('id,type,title,body,data,read_at,created_at').is('read_at', null).order('id', { ascending: false }).limit(20));
export async function bildirimYukle() {
  try { const list = await q<Bil[]>(db.from('notifications').select('id,type,title,body,data,read_at,created_at').order('id', { ascending: false }).limit(100)); set({ list, yeni: list.filter((x) => !x.read_at).length, loaded: true, error: false }); await goster(list, AppState.currentState === 'active'); }
  catch { set({ error: true, loaded: true }); }
}
/** Oturum açıkken haberleri anında alır. Döndürdüğü işlev dinlemeyi kapatır. */
export function bildirimDinle(uid: string) {
  const ch = db.channel('haber-' + Math.random()).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, (p) => {
    const n = p.new as Bil; if (!n?.id || s.list.some((x) => x.id === n.id)) return; set({ list: [n, ...s.list].slice(0, 200), yeni: s.yeni + 1 }); void goster([n]);
  }).subscribe((x) => { if (x === 'SUBSCRIBED') void bildirimYukle(); });
  void bildirimYukle(); // canlı bağlantı gecikse de liste hemen açılsın
  const a = AppState.addEventListener('change', (x) => { if (x === 'active') void bildirimYukle(); });
  return () => { a.remove(); void db.removeChannel(ch); set(BOS); };
}
export function okundu() { if (!s.yeni) return; const t = new Date().toISOString(); set({ yeni: 0, list: s.list.map((x) => (x.read_at ? x : { ...x, read_at: t })) }); void db.from('notifications').update({ read_at: t }).is('read_at', null).then(() => {}); if (Platform.OS !== 'web') void Notifications.dismissAllNotificationsAsync().catch(() => {}); }
