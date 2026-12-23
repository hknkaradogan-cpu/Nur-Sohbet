export const IS_ADMIN = process.env.EXPO_PUBLIC_VARIANT === 'admin';
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://zncepabuxmslvczwkkal.supabase.co';
// Herkese açık (publishable) anahtar: güvenlik veritabanındaki RLS kurallarıyla sağlanır.
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY || 'sb_publishable_nImCKU-9bQxrFMqEORan_A_Jct3YiPV';
export const UPDATE_URL = 'https://raw.githubusercontent.com/hknkaradogan-cpu/Nur-Sohbet/main/surum.json';
export const fileUrl = (bucket: string, path: string) => path.startsWith('https://') ? path : `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;
export const hlsUrl = (slug: string) => `${SUPABASE_URL}/functions/v1/radyo/${slug}.m3u8`;
// 1.1.0
