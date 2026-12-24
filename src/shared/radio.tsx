import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { db, rpc } from './api';
import { fileUrl, hlsUrl } from './config';
import { out } from './out';
import { cursor, type Cursor, type Stream } from './queue';

export type Channel = { id: string; slug: string; name: string; description: string | null; logo_url: string | null; listeners: number; stream: Stream | null;
  owner_id: string | null; owner_name: string | null; code: string | null; fallback_url: string | null; fallback_title: string | null; auto_category: string | null; followed: boolean };
/** Bu telefon mikrofonla yayındaysa radyo çalmaz (ses geri beslemesi olmasın). */
export const kilit: { yayinda: boolean; birak: (() => boolean) | null } = { yayinda: false, birak: null }; // birak: yayın yoksa konsolu kapatıp sesi radyoya verir
/** Aynı anda tek ses: Kur'an çalar ile radyo birbirini susturur. */
export const tekSes = { kuranDur: () => {} };
let masa: string | null = null; export const setMasa = (id: string | null) => { masa = id; };
export const resmi = (l: Channel[]) => l.filter((c) => !c.owner_id);
/** Açık duran kanal ekranı: başka kanala kendiliğinden geçilmez. */
let bakilan: string | null = null; export const setBakilan = (id: string | null) => { bakilan = id; };
/** Sunucudan yönetilen canlı yayın ayarları: parça süresi (ms) ve canlı hattın adresi. Hat boşsa ses yalnızca eski yoldan gider. */
export const canliAyar: { dilim: number; hat: string | null; liste: string | null } = { dilim: 1000, hat: null, liste: null };
export type Phase = 'kapali' | 'baglaniyor' | 'caliyor' | 'ara' | 'yayin_yok' | 'video';
type State = { channels: Channel[]; loaded: boolean; failed: boolean; current: string | null; on: boolean; phase: Phase; volume: number };

let st: State = { channels: [], loaded: false, failed: false, current: null, on: false, phase: 'kapali', volume: 1 };
const subs = new Set<() => void>();
const set = (p: Partial<State>) => { st = { ...st, ...p }; subs.forEach((f) => f()); };
let offset = 0;                       // sunucu saati - telefon saati
export const serverNow = () => Date.now() + offset;
const session = Crypto.randomUUID();
let key = '', keyStart = 0, retry = false, lastRefresh = 0, lastPing = 0, waitingSince = 0;

export const channelOf = (id: string | null, s = st) => s.channels.find((c) => c.id === id) ?? null;
export const nowPlaying = (c: Channel | null): Cursor | null => (c?.stream?.mode === 'music' ? cursor(c.stream, serverNow()) : null);
/** Kanal şu an gerçekten ses/görüntü veriyor mu? */
export const onAir = (c: Channel | null) => !!c && (c.stream ? c.stream.status === 'live' && (c.stream.mode !== 'music' || !!nowPlaying(c)) : !!c.fallback_url);

/** Dinleyiciye önerilecek kanal: önce ekipten birinin yaptığı canlı yayın, sonra çalan herhangi bir resmî radyo. */
const ekipte = (c: Channel) => !!c.stream && !c.stream.is_auto && onAir(c);
export const enIyi = (l: Channel[]) => { const r = resmi(l); return r.find(ekipte) ?? r.find(onAir) ?? r[0] ?? null; };
export const canliRadyolar = (l: Channel[]) => resmi(l).filter(ekipte);

/** Yalnızca yönetici kanallarının ve girilen kanalın haberini alır; yüzlerce üye kanalı açıkken telefon boşuna çalışmaz. */
let dinle: ReturnType<typeof db.channel> | null = null, dinleKey = '', bekle: ReturnType<typeof setTimeout> | undefined;
function haberAl() {
  const ids = [...new Set([...resmi(st.channels).map((c) => c.id), st.current, masa].filter((x): x is string => !!x))].sort().slice(0, 100); const k = ids.join(','); if (!k || k === dinleKey) return; dinleKey = k;
  if (dinle) void db.removeChannel(dinle);
  dinle = db.channel('yayinlar-' + Crypto.randomUUID()).on('postgres_changes', { event: '*', schema: 'public', table: 'radio_streams', filter: `channel_id=in.(${k})` }, () => { clearTimeout(bekle); bekle = setTimeout(() => void refresh(), 150); }).subscribe();
}
export async function refresh() {
  lastRefresh = Date.now();
  try {
    const t0 = Date.now();
    const r = await rpc<{ now: number; channels: Channel[]; canli?: { dilim?: number; hat?: string | null; liste?: string | null } | null }>('radio_now', { p_extra: masa && !resmi(st.channels).some((c) => c.id === masa) ? masa : st.current, p_full: masa });
    offset = r.now - (t0 + Date.now()) / 2; if (r.canli) { canliAyar.dilim = Math.max(500, Math.min(6000, Number(r.canli.dilim) || 1000)); canliAyar.hat = typeof r.canli.hat === 'string' && /^wss?:\/\//.test(r.canli.hat) ? r.canli.hat.replace(/\/+$/, '') : null; canliAyar.liste = typeof r.canli.liste === 'string' && /^\/(rest|functions)\/v1\/\S*\{kanal\}/.test(r.canli.liste) ? r.canli.liste : null; }
    const open = st.current && st.on ? channelOf(st.current) : null; // dinlenen kanal kapandıysa söyle
    if (open?.owner_id && !r.channels.some((c) => c.id === open.id) && !masa) r.channels.push({ ...open, stream: null });
    const cur = channelOf(st.current, { ...st, channels: r.channels });
    // Çalmayan bir üye kanalında ya da açılışta kapalı bir radyoda takılı kalma: yayındaki kanala geç.
    const sabit = st.on || !!masa || (!!cur && cur.id === bakilan); const kal = !!cur && (sabit || (!cur.owner_id && (st.loaded || onAir(cur))));
    set({ channels: r.channels, loaded: true, failed: false, current: (kal ? cur : enIyi(r.channels))?.id ?? null }); if (started) haberAl();
    apply();
  } catch { set({ failed: true, loaded: true }); }
}
/** Katılımcı listesi: kişi isterse adı yayıncıya görünmez, misafir sayılır. */
let gizli = false; export const gizliMi = () => gizli; export function setGizli(v: boolean) { gizli = v; void AsyncStorage.setItem('gizli-dinle', v ? '1' : '0').catch(() => {}); if (st.on) void ping(); }
/** Yayın sahnesi sayfası dinleyici sayılmaz. */
let sahne = false; export const sahneModu = () => { sahne = true; };
async function ping(leave = false) {
  if (!st.current || sahne) return; lastPing = Date.now();
  const id = st.current;
  const n = await rpc<number>('radio_ping_uye', { p_channel: id, p_session: session, p_leave: leave, p_gizli: gizli }).catch(() => null);
  if (n !== null) set({ channels: st.channels.map((c) => (c.id === id ? { ...c, listeners: n } : c)) });
}
const metaOf = (c: Channel) => { const n = nowPlaying(c); return { title: n ? n.item.title : (c.stream?.mode === 'mic' ? c.stream.calan : null) ?? c.stream?.title ?? c.fallback_title ?? c.name, artist: n?.item.artist ? `${n.item.artist} · ${c.name}` : c.name }; };

const hatAdresi = (yayin: string) => (canliAyar.hat ? `${canliAyar.hat}/d/${yayin}` : null);
/** Canlı yayın eski yoldan geliyorsa ara sıra hatta sorulur: yayıncının sesi oradan geliyorsa düşük gecikmeye geçilir. */
let yokla = 0; async function hatYokla() {
  const s = channelOf(st.current)?.stream; const u = s?.mode === 'mic' ? hatAdresi(s.id) : null; if (!u || !out.yedekte() || st.phase !== 'caliyor' || Date.now() - yokla < 30000) return; yokla = Date.now();
  try { const r = await fetch(u.replace(/^ws/, 'http')); if (r.ok && ((await r.json()) as { canli?: boolean }).canli && st.on && out.yedekte() && channelOf(st.current)?.stream?.id === s!.id) apply(true); } catch { /* hat kapalı */ }
}
function apply(force = false) {
  const c = channelOf(st.current);
  if (!st.on || !c) return;
  const s = c.stream;
  if (!s && c.fallback_url) { const k = 'yedek:' + c.id; if (k !== key || force) { key = k; waitingSince = Date.now(); out.load(c.fallback_url, false, 0); out.meta(metaOf(c)); set({ phase: 'baglaniyor' }); } return; }
  if (!s || s.status !== 'live') { key = ''; out.pause(); set({ phase: s?.status === 'paused' ? 'ara' : 'yayin_yok' }); return; }
  if (s.mode === 'youtube') { key = ''; out.pause(); set({ phase: 'video' }); return; }
  if (s.mode === 'mic') {
    const k = `mic:${s.id}`;
    if (k !== key || force) { key = k; waitingSince = Date.now(); out.canli(hatAdresi(s.id), hlsUrl(c.slug, canliAyar.liste)); out.meta(metaOf(c)); set({ phase: 'baglaniyor' }); }
    return;
  }
  const n = cursor(s, serverNow() + 1200); // parça bitişindeki küçük süre farklarını tolere et
  if (!n) { key = ''; out.pause(); set({ phase: 'ara' }); return; }
  const k = `muz:${n.item.k}`;
  if (k !== key || Math.abs(n.startsAt - keyStart) > 3000 || force) {
    key = k; keyStart = n.startsAt; waitingSince = Date.now();
    out.load(fileUrl('radio-library', n.item.path), false, Math.max(0, (serverNow() - n.startsAt) / 1000));
    out.meta(metaOf(c)); set({ phase: 'baglaniyor' });
  }
}
let hizli = 0, tekrar: ReturnType<typeof setTimeout> | undefined; // canlı yayın yeni başladıysa ses listesi bir iki saniye sonra dolar: beklemeden yeniden denenir
out.listen((s) => {
  if (s.error) { retry = true; if (st.on) { set({ phase: 'baglaniyor' }); if (channelOf(st.current)?.stream?.mode === 'mic' && hizli < 8) { hizli++; clearTimeout(tekrar); tekrar = setTimeout(() => { if (st.on && st.phase === 'baglaniyor') { retry = false; key = ''; apply(); } }, 1200); } } return; }
  if (s.ended) { key = ''; apply(); return; }
  if (s.playing) {
    waitingSince = 0; hizli = 0;
    if (!st.on) { set({ on: true }); out.resume(); void refresh(); }        // kilit ekranından devam ettirildi
    if (st.phase !== 'caliyor') { set({ phase: 'caliyor' }); if (Date.now() - lastPing > 5000) void ping(); }
  } else if (s.buffering) { if (!waitingSince) waitingSince = Date.now(); if (st.on && st.phase === 'caliyor') set({ phase: 'baglaniyor' }); }
  else if (s.idle && st.on && st.phase === 'caliyor') { set({ on: false, phase: 'kapali' }); void ping(true); } // kilit ekranı / kulaklık duraklattı
}, () => {
  if (!st.on) return;
  if (Date.now() - lastPing > 30000) void ping(); void hatYokla();
  const stuck = waitingSince && Date.now() - waitingSince > 15000 && (st.phase === 'baglaniyor');
  if (retry || stuck) { retry = false; key = ''; void refresh(); }
  else if (Date.now() - lastRefresh > 20000) void refresh();
});

export const radio = {
  on: () => st.on, current: () => st.current,
  async play(id = st.current) {
    if (!id || (kilit.yayinda && !kilit.birak?.())) return;
    tekSes.kuranDur();
    if (st.current !== id && st.on) await ping(true);
    key = ''; set({ current: id, on: true, phase: 'baglaniyor' });
    void AsyncStorage.setItem('kanal', id).catch(() => {});
    const c = channelOf(id); await out.begin(c ? metaOf(c) : { title: 'Nur Dini Sohbet' });
    await refresh(); void ping();
  },
  stop() { set({ on: false, phase: 'kapali' }); key = ''; out.end(); void ping(true); },
  toggle() { if (st.on) radio.stop(); else void radio.play(); },
  select(id: string) { if (id === st.current) return; if (st.on) void radio.play(id); else { set({ current: id }); void AsyncStorage.setItem('kanal', id).catch(() => {}); } },
  step(d: number) { const i = st.channels.findIndex((c) => c.id === st.current); const n = st.channels.length; if (n) radio.select(st.channels[(i + d + n) % n].id); },
  volume(v: number) { set({ volume: v }); out.volume(v); },
};

let started = false;
function start() {
  if (started) return; started = true;
  void AsyncStorage.getItem('gizli-dinle').then((x) => { gizli = x === '1'; }).catch(() => {});
  void AsyncStorage.getItem('kanal').then((id) => { if (id && !st.current) set({ current: id }); }).catch(() => {}).then(refresh);
  setInterval(() => { if (AppState.currentState === 'active' && Date.now() - lastRefresh > (masa ? 10000 : 30000)) void refresh(); }, 5000);
  AppState.addEventListener('change', (s) => { if (s === 'active' && Date.now() - lastRefresh > 5000) void refresh(); });
}
export function useRadio() {
  useEffect(start, []);
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => st, () => st);
  return { ...s, channel: channelOf(s.current, s) };
}
