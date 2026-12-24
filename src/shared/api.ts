import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { SUPABASE_KEY, SUPABASE_URL } from './config';

export const db = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: Platform.OS === 'web', flowType: 'pkce' },
});
if (Platform.OS !== 'web') AppState.addEventListener('change', (s) => (s === 'active' ? db.auth.startAutoRefresh() : db.auth.stopAutoRefresh()));

const MSG: [string, string][] = [
  ['UYELIK_GEREKLI', 'Bunun için üye olman gerekiyor.'], ['HESAP_ENGELLI', 'Hesabın topluluk kuralları nedeniyle kısıtlandı.'],
  ['SUSTURULDUN', 'Bu kanalda bir süreliğine mesaj gönderemezsin.'], ['COK_HIZLI', 'Çok hızlı gönderiyorsun. Biraz bekleyip tekrar dene.'],
  ['BOS_MESAJ', 'Önce bir şey yazmalısın.'], ['YAYIN_IZNI_YOK', 'Bu dua için yayında okunma izni verilmemiş.'], ['DUVAR_IZNI_YOK', 'Bu dua yalnızca ekibe gönderilmiş, duvarda paylaşılamaz.'],
  ['SU_AN_CALIYOR', 'Çalan parça sıradan çıkarılamaz. “Sonraki” ile geçebilirsin.'], ['PARCA_YOK', 'Parça arşivde bulunamadı.'], ['SIRA_DOLU', 'Sıra dolu (en fazla 300 parça).'],
  ['YAYIN_BITTI', 'Bu yayın sona ermiş.'], ['KENDI_HESABIN', 'Kendi yetkini değiştiremezsin.'], ['YETKI_YOK', 'Bu işlem için yetkin yok.'], ['UYE_YOK', 'Bu hesap zaten silinmiş.'],
  ['AD_YASAK', 'Bu ad kullanılamaz. Resmî kanalı çağrıştırmayan bir ad seç.'], ['ISTEK_KAPALI', 'Bu kanalda istek kapalı.'], ['SIMDI_CALIYOR', 'Bu parça şu an çalıyor.'], ['ZATEN_SIRADA', 'Bu parça zaten istek sırasında.'],
  ['mikrofon-izni', 'Yayın için mikrofon izni vermelisin.'],
  ['Invalid login credentials', 'E-posta ya da şifre hatalı.'], ['Email not confirmed', 'E-postanı henüz doğrulamadın. Gelen kutundaki bağlantıya dokun.'],
  ['already registered', 'Bu e-posta zaten kayıtlı. Giriş yapmayı dene.'], ['Password should', 'Şifre en az 8 karakter olmalı.'], ['weak', 'Daha güçlü bir şifre seç.'],
  ['not authorized', 'Doğrulama e-postası bu adrese gönderilemedi. E-posta gönderimi henüz kurulmamış olabilir.'], ['sending confirmation', 'Doğrulama e-postası gönderilemedi. Daha sonra tekrar dene.'],
  ['rate limit', 'Çok sayıda deneme yapıldı. Bir süre sonra tekrar dene.'], ['For security purposes', 'Tekrar denemeden önce bir dakika bekle.'],
  ['profiles_username', 'Bu kullanıcı adı alınmış.'], ['username_check', 'Kullanıcı adı 3-24 karakter olmalı; küçük harf, rakam, nokta ve alt çizgi içerebilir.'],
  ['maximum allowed size', 'Dosya 50 MB sınırını aşıyor.'], ['mime type', 'Bu dosya türü desteklenmiyor.'], ['row-level security', 'Bu işlem için yetkin yok.'],
  ['PGRST202', 'Sunucu kurulumu tamamlanmamış.'], ['PGRST205', 'Sunucu kurulumu tamamlanmamış.'],
  ['Network request failed', 'İnternet bağlantısı yok ya da çok zayıf.'], ['Failed to fetch', 'İnternet bağlantısı yok ya da çok zayıf.'], ['fetch', 'Sunucuya ulaşılamadı. Bağlantını kontrol et.'],
];
/** Kullanıcıya olduğu gibi gösterilecek açıklama. */
export class Mesaj extends Error {}
export function hata(e: unknown): string {
  if (e instanceof Mesaj) return e.message;
  const x = e as { message?: string; code?: string } | null;
  const s = `${x?.message ?? e} ${x?.code ?? ''}`;
  return MSG.find(([k]) => s.toLowerCase().includes(k.toLowerCase()))?.[1] ?? 'Bir sorun oluştu. Tekrar dene.';
}
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw error;
  return data as T;
}
export async function q<T>(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data as T;
}
