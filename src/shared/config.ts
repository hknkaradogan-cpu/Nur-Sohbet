import { Platform } from 'react-native';
export const IS_ADMIN = process.env.EXPO_PUBLIC_VARIANT === 'admin';
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://zncepabuxmslvczwkkal.supabase.co';
// Herkese açık (publishable) anahtar: güvenlik veritabanındaki RLS kurallarıyla sağlanır.
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY || 'sb_publishable_nImCKU-9bQxrFMqEORan_A_Jct3YiPV';
export const UPDATE_URL = 'https://raw.githubusercontent.com/hknkaradogan-cpu/Nur-Sohbet/main/surum.json';
export const fileUrl = (bucket: string, path: string) => path.startsWith('https://') ? path : `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;
/** Canlı yayının ses listesi. Yolu sunucu değiştirebilir (app_settings 'canli'.liste); yalnızca kendi sunucumuzdaki bir yol olabilir. */
export const hlsUrl = (slug: string, yol: string | null) => SUPABASE_URL + (yol ?? '/functions/v1/radyo/{kanal}.m3u8').replace('{kanal}', slug).replace('{anahtar}', SUPABASE_KEY).replace('{sistem}', Platform.OS);
// 1.1.0
