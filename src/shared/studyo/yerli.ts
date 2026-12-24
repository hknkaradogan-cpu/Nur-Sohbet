import { requireOptionalNativeModule } from 'expo';
import { getRecordingPermissionsAsync, requestNotificationPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import { File } from 'expo-file-system';
import type { Yerli } from './yerliTur';
// Telefondaki ses mikseri (modules/nur-mikser). Bilgisayar ve iPhone tarayıcısındaki karşılığı: yerli.web.ts
export const M = requireOptionalNativeModule<Yerli>('NurMikser');
/** Mikserin hazırladığı yayın parçası: okunur, gidince silinir. */
export const dilimOku = async (yol: string): Promise<ArrayBuffer> => (await new File('file://' + yol).bytes()).buffer as ArrayBuffer;
export const dilimSil = (yol: string) => { try { const f = new File('file://' + yol); if (f.exists) f.delete(); } catch { /* geçici dosya */ } };
export async function mikIzni() { if ((await getRecordingPermissionsAsync()).granted) return; if (!(await requestRecordingPermissionsAsync()).granted) throw new Error('mikrofon-izni'); }
export const bildirimIzni = () => requestNotificationPermissionsAsync().then(() => {}).catch(() => {});
