import { AudioModule, createAudioPlayer, getRecordingPermissionsAsync, requestNotificationPermissionsAsync, requestRecordingPermissionsAsync, setAudioModeAsync, type AudioPlayer, type AudioRecorder } from 'expo-audio';
import { File, type FileHandle } from 'expo-file-system';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { AdtsSegmenter, type Segment } from '../adts';
import { db, rpc } from '../api';
import { kilit, radio } from '../radio';
import type { Caster, CastState } from './caster.types';

// Mikrofonu tek ve kesintisiz bir AAC dosyasına kaydeder; büyüyen dosyayı 4 saniyelik parçalar hâlinde sunucuya iletir.
const REC = { extension: '.aac', sampleRate: 44100, numberOfChannels: 1, bitRate: 48000, isMeteringEnabled: true,
  android: { outputFormat: 'aac_adts' as const, audioEncoder: 'aac' as const, audioSource: 'mic' as const }, ios: { outputFormat: 'aac ', audioQuality: 96 }, web: {} };
const MAX_QUEUE = 6;
let st: CastState = { on: false, level: 0, sent: 0, pending: 0, weak: false, error: null };
const subs = new Set<() => void>(); const set = (p: Partial<CastState>) => { st = { ...st, ...p }; subs.forEach((f) => f()); };
let rec: AudioRecorder | null = null, fh: FileHandle | null = null, file: File | null = null, timer: ReturnType<typeof setInterval> | undefined;
let saat: AudioPlayer | null = null; // sessiz saat: uygulama arka plandayken de parça göndermeyi sürdürür
let lastRead = 0;
let seg = new AdtsSegmenter(), queue: { s: Segment; disc: number }[] = [], stream = '', seq = 0, disc = 0, busy = false, gen = 0;

async function pump(g: number) {
  if (busy) return; busy = true;
  try {
    while (queue.length && g === gen) {
      const { s, disc: d } = queue[0]; const n = seq;
      try {
        const { error } = await db.storage.from('radio-live').upload(`${stream}/${n}.aac`, s.data.buffer as ArrayBuffer, { contentType: 'audio/aac', cacheControl: '3600', upsert: false });
        if (error && !/exist|duplicate/i.test(error.message)) throw error;
        await rpc('push_segment', { p_stream: stream, p_seq: n, p_ms: s.ms, p_disc: d });
        if (g !== gen) return;
        queue.shift(); seq++; set({ sent: st.sent + 1, pending: queue.length, weak: queue.length > 2, error: null });
        if (n % 15 === 0 && n > 45) void db.storage.from('radio-live').remove(Array.from({ length: 15 }, (_, i) => `${stream}/${n - 45 + i}.aac`)).catch(() => {});
      } catch (e) {
        if (/YAYIN_BITTI|YETKI_YOK/.test((e as Error)?.message ?? '')) { set({ error: 'Yayın sunucuda sona ermiş.' }); void caster.stop(); return; }
        set({ weak: true, pending: queue.length }); await new Promise((r) => setTimeout(r, 1200));
      }
    }
  } finally { busy = false; }
}
function read() {
  if (!rec || !file || Date.now() - lastRead < 250) return; lastRead = Date.now();
  try {
    const m = rec.getStatus().metering ?? -160; set({ level: Math.max(0, Math.min(1, (m + 50) / 45)) });
    fh ??= file.exists ? file.open() : null; if (!fh) return;
    const size = file.size ?? 0; const off = fh.offset ?? 0; if (size <= off) return;
    const segs = seg.push(fh.readBytesSync(Math.min(size - off, 262144)));
    for (const s of segs) queue.push({ s, disc });
    if (queue.length > MAX_QUEUE) { queue = queue.slice(-2); disc++; queue.forEach((x) => { x.disc = disc; }); } // bağlantı geride kaldı: canlıya dön
    if (segs.length) void pump(gen);
  } catch (e) { set({ error: 'Kayıt okunamadı: ' + (e as Error).message }); }
}
/** Bitmiş yayınlardan kalan ses parçalarını siler. */
async function sweep(keep: string) {
  const { data } = await db.storage.from('radio-live').list('', { limit: 50 });
  for (const d of data ?? []) if (d.name !== keep) { const { data: s } = await db.from('radio_streams').select('status').eq('id', d.name).maybeSingle(); if (s && s.status !== 'ended') continue;
    const { data: f } = await db.storage.from('radio-live').list(d.name, { limit: 1000 }); if (f?.length) await db.storage.from('radio-live').remove(f.map((x) => `${d.name}/${x.name}`)); }
}
const ses = (arka: boolean) => setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, shouldPlayInBackground: true, allowsBackgroundRecording: arka, interruptionMode: 'mixWithOthers', shouldRouteThroughEarpiece: false });
async function begin(id: string) {
  if (!(await requestRecordingPermissionsAsync()).granted && !(await getRecordingPermissionsAsync()).granted) throw new Error('mikrofon-izni');
  await requestNotificationPermissionsAsync().catch(() => {});
  kilit.yayinda = true; radio.stop();
  await ses(true);
  await rpc('stream_mode', { p_stream: id, p_mode: 'mic' });
  const { data } = await db.from('radio_streams').select('started_at').eq('id', id).single();
  gen++; stream = id; disc = 0; queue = []; seg = new AdtsSegmenter();
  seq = Math.max(seq + 1, Math.floor((Date.now() - Date.parse(data!.started_at)) / 1000) + 5); // aynı yayında dosya adları hiç çakışmaz
  let not: string | null = null;
  try { rec = new AudioModule.AudioRecorder(REC); await rec.prepareToRecordAsync(REC); }
  catch (e) { // arka plan kayıt servisi bu telefonda açılmıyorsa yayını yine de başlat, ekranı açık tutmasını iste
    if (!/service/i.test((e as Error)?.message ?? '')) throw e;
    await ses(false); rec = new AudioModule.AudioRecorder(REC); await rec.prepareToRecordAsync(REC); not = 'Yayındasın. Bu telefonda ekran kapanırsa sesin kesilebilir, uygulamayı açık tut.';
  }
  rec.record();
  file = new File(rec.uri!); fh = null;
  await activateKeepAwakeAsync('yayin').catch(() => {});
  set({ on: true, sent: 0, pending: 0, weak: false, error: null, not, level: 0 });
  timer = setInterval(read, 400);
  saat = createAudioPlayer(require('../../../assets/sessiz.mp3'), { updateInterval: 1000 }); saat.loop = true; saat.addListener('playbackStatusUpdate', read); saat.play();
  void sweep(id).catch(() => {});
}
export const caster: Caster = {
  supported: true, state: () => st, subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; },
  async start(id) {
    if (st.on) return;
    for (let k = 0; ; k++) try { await begin(id); return; } catch (e) {
      kilit.yayinda = false; gen++; clearInterval(timer); try { await rec?.stop(); } catch { /* hiç başlamamış */ } try { saat?.remove(); } catch { /* hiç açılmamış */ } rec = null; saat = null; file = null; fh = null; set({ on: false, level: 0 });
      if (k || /mikrofon-izni|YETKI_YOK|YAYIN_BITTI|HESAP_ENGELLI/.test((e as Error)?.message ?? '')) throw e;
      await new Promise((r) => setTimeout(r, 900)); // ses donanımı o an meşgul olabilir, bir kez daha dene
    }
  },
  async stop() {
    if (!st.on) return; clearInterval(timer); set({ on: false, level: 0 }); gen++; kilit.yayinda = false;
    try { await rec?.stop(); } catch { /* kayıt zaten durmuş */ }
    try { fh?.close(); file?.delete(); } catch { /* geçici dosya */ }
    saat?.remove(); saat = null; rec = null; fh = null; file = null; queue = []; deactivateKeepAwake('yayin');
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, shouldPlayInBackground: true, allowsBackgroundRecording: false, interruptionMode: 'doNotMix' }).catch(() => {});
  },
};
