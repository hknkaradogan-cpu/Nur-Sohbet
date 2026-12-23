import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
export type Routes = { Sekmeler: undefined; Giris: { reason?: string } | undefined; Namaz: undefined; Ders: { key: string }; Sureler: undefined; Sure: { n: number }; Akis: undefined; Dualarim: undefined; Hesap: undefined; Metin: { doc: 'gizlilik' | 'kosullar' | 'kurallar' }; Tesbih: undefined; Dua: { id: string }; Bildirimler: undefined; Kanal: { id: string }; Masa: { id: string }; Dosyalarim: undefined; Dualar: undefined;
  'Ana Sayfa': undefined; Radyo: undefined; Sohbet: undefined; "Kur'an": undefined; Öğren: undefined; Profil: undefined };
export const useNav = () => useNavigation<NavigationProp<Routes>>();
