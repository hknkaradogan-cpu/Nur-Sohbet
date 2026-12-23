import * as ImagePicker from 'expo-image-picker';
import React from 'react';
import { Image, View } from 'react-native';
import { db } from './api';
import { fileUrl } from './config';
import { c, T, trUp } from './ui';
export const Avatar = ({ url, name, s = 44 }: { url?: string | null; name: string; s?: number }) => url ? <Image source={{ uri: url }} style={{ width: s, height: s, borderRadius: s / 2, borderWidth: 1, borderColor: c.gold }} /> :
  <View style={{ width: s, height: s, borderRadius: s / 2, borderWidth: 1, borderColor: c.gold, backgroundColor: '#1d2f5a', alignItems: 'center', justifyContent: 'center' }}><T w={700} s={s * 0.4} k={c.goldL}>{trUp(name.trim().slice(0, 1) || '?')}</T></View>;
/** Kare görsel seçer, verilen depoya yükler ve adresini döndürür. */
export async function pickImage(bucket: 'avatars' | 'channel-logos', dir: string): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 });
  if (r.canceled) return null; const a = r.assets[0]; const type = a.mimeType === 'image/png' ? 'image/png' : a.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';
  const body = await fetch(a.uri).then((x) => x.arrayBuffer()); const path = `${dir}/${Date.now()}.${type.slice(6)}`;
  const { error } = await db.storage.from(bucket).upload(path, body, { contentType: type, cacheControl: '31536000' }); if (error) throw error;
  return fileUrl(bucket, path);
}
