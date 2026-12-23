import * as Application from 'expo-application';
import * as BackgroundTask from 'expo-background-task';
import { File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { db, q } from './api';
import { IS_ADMIN, UPDATE_URL } from './config';
import { Btn, c, Mut, Sheet, T } from './ui';

export type Release = { version: string; code: number; notes?: string; url: string; force?: boolean };
export const myCode = () => Number(Application.nativeBuildVersion ?? 0);
export const myVersion = () => Application.nativeApplicationVersion ?? 'web';

/** Yeni sürüm varsa döndürür. Kullanıcı sürümü GitHub'dan, ekip sürümü yalnızca ekibe açık depodan gelir. */
export async function checkUpdate(): Promise<Release | null> {
  if (Platform.OS !== 'android') return null;
  if (IS_ADMIN) {
    const [r] = await q<{ code: number; version: string; path: string; notes: string }[]>(db.from('staff_releases').select('code,version,path,notes').order('code', { ascending: false }).limit(1));
    if (!r || r.code <= myCode()) return null;
    const { data, error } = await db.storage.from('staff-apps').createSignedUrl(r.path, 3600);
    if (error) throw error;
    return { ...r, url: data.signedUrl };
  }
  const j = await fetch(`${UPDATE_URL}?t=${Math.floor(Date.now() / 300000)}`, { headers: { 'Cache-Control': 'no-cache' } }).then((r) => r.json());
  const u = j.user as Release & { min?: number };
  return u?.url && u.code > myCode() ? { ...u, force: myCode() < (u.min ?? 0) } : null;
}

const TASK = 'nur-kontrol';
TaskManager.defineTask(TASK, async () => {
  try {
    const u = await checkUpdate();
    if (u && (await AsyncStorage.getItem('guncelleme-bildirildi')) !== String(u.code)) {
      await Notifications.scheduleNotificationAsync({ content: { title: 'Yeni güncelleme var', body: `Nur Sohbet ${u.version} hazır. Dokunup güncelleyebilirsin.` }, trigger: null });
      await AsyncStorage.setItem('guncelleme-bildirildi', String(u.code));
    }
    if (!IS_ADMIN && (await db.auth.getSession()).data.session) {
      const last = Number((await AsyncStorage.getItem('son-bildirim')) ?? 0);
      const rows = await q<{ id: number; title: string; body: string | null }[]>(db.from('notifications').select('id,title,body').is('read_at', null).gt('id', last).order('id').limit(5));
      for (const n of rows) await Notifications.scheduleNotificationAsync({ content: { title: n.title, body: n.body ?? '' }, trigger: null });
      if (rows.length) await AsyncStorage.setItem('son-bildirim', String(rows[rows.length - 1].id));
    }
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch { return BackgroundTask.BackgroundTaskResult.Failed; }
});
if (Platform.OS !== 'web') Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });

export async function enableNotifications(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'Nur Sohbet', importance: Notifications.AndroidImportance.DEFAULT });
  const p = await Notifications.requestPermissionsAsync();
  if (p.granted) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 60 * 3 }).catch(() => {});
  return p.granted;
}

export function UpdateGate({ children }: { children: React.ReactNode }) {
  const [u, setU] = useState<Release | null>(null); const [open, setOpen] = useState(false); const [pct, setPct] = useState<number | null>(null);
  const look = useCallback(() => void checkUpdate().then((r) => { if (r) { setU(r); setOpen(true); } }).catch(() => {}), []);
  useEffect(() => {
    look(); let last = Date.now();
    const s = AppState.addEventListener('change', (x) => { if (x === 'active' && Date.now() - last > 3600000) { last = Date.now(); look(); } });
    return () => s.remove();
  }, [look]);
  const install = async () => {
    const f = new File(Paths.cache, `nur-sohbet-${u!.code}.apk`);
    if (!f.exists) {
      setPct(0);
      try { const tmp = new File(Paths.cache, 'indirilen.apk'); if (tmp.exists) tmp.delete();
        await File.createDownloadTask(u!.url, tmp, { onProgress: (d) => setPct(d.totalBytes > 0 ? d.bytesWritten / d.totalBytes : 0) }).downloadAsync(); tmp.rename(f.name);
      } finally { setPct(null); }
    }
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data: new File(Paths.cache, f.name).contentUri, flags: 1, type: 'application/vnd.android.package-archive' });
  };
  return <>{children}<Sheet open={open && !!u} onClose={() => { if (!u?.force) setOpen(false); }} title="Yeni güncelleme var">
    <T w={600}>Sürüm {u?.version}</T>{u?.notes ? <T k={c.mut}>{u.notes}</T> : null}
    {pct !== null ? <View accessibilityLabel={`İndirildi yüzde ${Math.round(pct * 100)}`} style={{ height: 10, borderRadius: 5, backgroundColor: '#26365c', overflow: 'hidden' }}><View style={{ height: 10, width: `${pct * 100}%`, backgroundColor: c.gold }} /></View> : null}
    <Btn title={pct !== null ? `İndiriliyor, yüzde ${Math.round(pct * 100)}` : 'Güncelle'} icon="download-simple" onPress={install} />
    <Mut>Hesabın ve ayarların kalır. Android ilk seferde bu uygulamadan yüklemeye izin vermeni isteyebilir.</Mut>
    {u?.force ? null : <Btn kind="text" title="Daha sonra" onPress={() => setOpen(false)} />}
  </Sheet></>;
}
