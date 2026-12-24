import * as Location from 'expo-location';
const sureli = <X,>(p: Promise<X>, ms: number) => Promise.race([p, new Promise<never>((_, r) => setTimeout(() => r(new Error('süre doldu')), ms))]);
/** Telefonun yerini bulur; izin yoksa null. Önce yakın zamanda bilinen yer, sonra baz istasyonu ve Wi-Fi, o da olmazsa GPS. */
export async function konumAl(): Promise<{ lat: number; lon: number } | null> {
  if (!(await Location.requestForegroundPermissionsAsync()).granted) return null;
  if (!(await Location.hasServicesEnabledAsync())) await Location.enableNetworkProviderAsync().catch(() => {}); // "Konumu aç" penceresi
  const al = (accuracy: Location.Accuracy, ms: number) => sureli(Location.getCurrentPositionAsync({ accuracy }), ms);
  const k = (await Location.getLastKnownPositionAsync({ maxAge: 600000 }).catch(() => null)) ?? (await al(Location.Accuracy.Balanced, 8000).catch(() => al(Location.Accuracy.High, 20000)).catch(() => Location.getLastKnownPositionAsync()));
  if (!k) throw new Error('konum yok'); return { lat: k.coords.latitude, lon: k.coords.longitude };
}
