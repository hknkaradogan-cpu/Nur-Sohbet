import { createAudioPlayer } from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import { File as FsFile } from 'expo-file-system';
import { Platform } from 'react-native';
import { db, q } from '../api';
import { SUPABASE_KEY, SUPABASE_URL } from '../config';
import { trackTitle } from '../queue';
export type Picked = { uri: string; name: string; size: number; file?: Blob };
const TYPE: Record<string, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', wav: 'audio/wav' };
const ext = (n: string) => n.split('.').pop()!.toLowerCase();
export async function pickAudio(): Promise<Picked[]> {
  const r = await DocumentPicker.getDocumentAsync({ type: 'audio/*', multiple: true, copyToCacheDirectory: true });
  return r.canceled ? [] : r.assets.map((a) => ({ uri: a.uri, name: a.name, size: a.size ?? 0, file: (a as { file?: Blob }).file }));
}
function duration(uri: string): Promise<number> {
  return new Promise((ok, no) => {
    const bad = () => no(new Error('Ses dosyası okunamadı.'));
    if (Platform.OS === 'web') { const a = new Audio(); a.preload = 'metadata'; a.onloadedmetadata = () => (isFinite(a.duration) ? ok(a.duration * 1000) : bad()); a.onerror = bad; a.src = uri; return; }
    const p = createAudioPlayer({ uri }, { updateInterval: 200 }); const end = (f: () => void) => { clearTimeout(t); clearInterval(i); p.remove(); f(); };
    const t = setTimeout(() => end(bad), 15000); const i = setInterval(() => { if (p.isLoaded && p.duration > 0) { const d = p.duration * 1000; end(() => ok(d)); } }, 150);
  });
}
/** Dosyayı ilerleme bildirerek depoya koyar. */
export async function put(bucket: string, path: string, type: string, f: Picked, progress: (n: number) => void) {
  const token = (await db.auth.getSession()).data.session?.access_token; if (!token) throw new Error('UYELIK_GEREKLI');
  const url = `${SUPABASE_URL}/storage/v1/object/${bucket}/${path}`; const headers = { Authorization: `Bearer ${token}`, apikey: SUPABASE_KEY, 'Content-Type': type, 'cache-control': 'max-age=31536000' };
  if (Platform.OS !== 'web') { const r = await new FsFile(f.uri).createUploadTask(url, { httpMethod: 'POST', headers, mimeType: type, onProgress: (p) => progress(p.totalBytes > 0 ? p.bytesSent / p.totalBytes : 0) }).uploadAsync(); if (r.status >= 300) throw new Error(r.body); return; }
  const body = f.file ?? (await fetch(f.uri).then((x) => x.blob()));
  await new Promise<void>((ok, no) => { const x = new XMLHttpRequest(); x.open('POST', url); for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v); x.upload.onprogress = (e) => progress(e.loaded / e.total); x.onload = () => (x.status < 300 ? ok() : no(new Error(x.responseText))); x.onerror = () => no(new Error('Network request failed')); x.send(body); });
}
export async function uploadTrack(f: Picked, category: string, uid: string, shared: boolean, progress: (n: number) => void): Promise<string> {
  const e = ext(f.name); if (!TYPE[e]) throw new Error('mime type'); if (f.size > 52428800) throw new Error('maximum allowed size');
  const ms = Math.round(await duration(f.uri)); const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${e}`;
  await put('radio-library', path, TYPE[e], f, progress);
  try { return (await q<{ id: string }>(db.from('radio_tracks').insert({ title: trackTitle(f.name), category, path, duration_ms: ms, size_bytes: f.size, rights_confirmed: true, uploaded_by: uid, shared }).select('id').single())).id; }
  catch (x) { await db.storage.from('radio-library').remove([path]); throw x; }
}
