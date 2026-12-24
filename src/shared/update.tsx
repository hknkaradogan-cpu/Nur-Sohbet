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
import { goster, kanallariKur, yeniHaberler } from './bildirim';
import { IS_ADMIN, UPDATE_URL } from './config';
import { Btn, c, Mut, Sheet, T, useToast } from './ui';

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
      await Notifications.scheduleNotificationAsync({ content: { title: 'Yeni güncelleme var', body: `Nur Dini Sohbet ${u.version} hazır. Dokunup güncelleyebilirsin.` }, trigger: null });
      await AsyncStorage.setItem('guncelleme-bildirildi', String(u.code));
    }
    if ((await db.auth.getSession()).data.session) await goster(await yeniHaberler());
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch { return BackgroundTask.BackgroundTaskResult.Failed; }
});
if (Platform.OS !== 'web') Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });

const ARALIK = 15; // dakika: uygulama tamamen kapalıyken haberlere bakma sıklığı (Android'in izin verdiği en kısa süre)
export async function enableNotifications(sor = true): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  await kanallariKur().catch(() => {});
  const p = sor ? await Notifications.requestPermissionsAsync() : await Notifications.getPermissionsAsync();
  if (p.granted) try {
    if (await TaskManager.isTaskRegisteredAsync(TASK) && (await AsyncStorage.getItem('haber-aralik')) !== String(ARALIK)) await BackgroundTask.unregisterTaskAsync(TASK);
    await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: ARALIK }); await AsyncStorage.setItem('haber-aralik', String(ARALIK));
  } catch { /* arka plan denetimi olmasa da uygulama açıkken haber gelir */ }
  return p.granted;
}

/** APK'yı uygulama içinde indirir ve Android'in kurulum ekranını açar. İnmiş dosya varsa yeniden indirmez. */
export async function apkKur(url: string, ad: string, ilerleme: (oran: number | null) => void) {
  const f = new File(Paths.cache, ad);
  if (!f.exists) {
    ilerleme(0);
    try { const tmp = new File(Paths.cache, 'indirilen.apk'); if (tmp.exists) tmp.delete();
      await File.createDownloadTask(url, tmp, { onProgress: (d) => ilerleme(d.totalBytes > 0 ? d.bytesWritten / d.totalBytes : 0) }).downloadAsync(); tmp.rename(ad);
    } finally { ilerleme(null); }
  }
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data: new File(Paths.cache, ad).contentUri, flags: 1, type: 'application/vnd.android.package-archive' });
}

let ac: ((r: Release) => void) | null = null;
/** "Güncellemeleri denetle": yeni sürüm varsa güncelleme penceresini hemen açar. Yoksa false döner. */
export async function guncellemeBak(): Promise<boolean> { const r = await checkUpdate(); if (r) ac?.(r); return !!r; }

export function UpdateGate({ children }: { children: React.ReactNode }) {
  const [u, setU] = useState<Release | null>(null); const [open, setOpen] = useState(false); const [pct, setPct] = useState<number | null>(null); const toast = useToast();
  useEffect(() => { ac = (r) => { setU(r); setOpen(true); }; return () => { ac = null; }; }, []);
  const look = useCallback(() => void checkUpdate().then((r) => { if (r) { setU(r); setOpen(true); } }).catch(() => {}), []);
  useEffect(() => {
    look(); let last = Date.now();
    const s = AppState.addEventListener('change', (x) => { if (x === 'active' && Date.now() - last > 3600000) { last = Date.now(); look(); } });
    return () => s.remove();
  }, [look]);
  const install = async () => { if (pct !== null) return; try { await apkKur(u!.url, `nur-sohbet-${u!.code}.apk`, setPct); } catch (e) { toast('Güncelleme indirilemedi. İnternetini denetleyip yeniden dokun.', true); console.warn('guncelleme', String(e)); } };
  return <>{children}<Sheet open={open && !!u} onClose={() => { if (!u?.force) setOpen(false); }} title="Yeni güncelleme var">
    <T w={600}>Sürüm {u?.version}</T>{u?.notes ? <T k={c.mut}>{u.notes}</T> : null}
    {pct !== null ? <View accessibilityLabel={`İndirildi yüzde ${Math.round(pct * 100)}`} style={{ height: 10, borderRadius: 5, backgroundColor: '#26365c', overflow: 'hidden' }}><View style={{ height: 10, width: `${pct * 100}%`, backgroundColor: c.gold }} /></View> : null}
    <Btn title={pct !== null ? `İndiriliyor, yüzde ${Math.round(pct * 100)}` : 'Güncelle'} icon="download-simple" onPress={install} />
    <Mut>Hesabın ve ayarların kalır. Android ilk seferde bu uygulamadan yüklemeye izin vermeni isteyebilir.</Mut>
    {u?.force ? null : <Btn kind="text" title="Daha sonra" onPress={() => setOpen(false)} />}
  </Sheet></>;
}
