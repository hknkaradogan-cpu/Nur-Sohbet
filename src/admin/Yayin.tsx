import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { ScrollView, View } from 'react-native';
import { db, hata, q, rpc } from '../shared/api';
import { nowPlaying, refresh, serverNow, useRadio, type Channel } from '../shared/radio';
import { youtubeId } from '../shared/queue';
import { useLoad, useTick } from '../shared/useLoad';
import { ago, Between, Btn, c, Card, Empty, Field, H, Icon, IconBtn, Live, Loading, mmss, Mut, Pill, Row, Screen, Sheet, T, Toggle, useToast } from '../shared/ui';
import { sor } from '../shared/sor';
import { caster } from './caster';
import { useMe } from './ctx';
import { KAT, type Track } from './Arsiv';

let pick: string | null = null; const ps = new Set<() => void>(); // seçili kanal bütün sekmelerde ortak
export const setKanal = (id: string) => { pick = id; ps.forEach((f) => f()); };
export function useKanal() { const id = useSyncExternalStore((f) => { ps.add(f); return () => ps.delete(f); }, () => pick, () => pick); const r = useRadio(); const { me } = useMe(); const list = r.channels.filter((x) => me?.channels.includes(x.id)); return { list, ch: list.find((x) => x.id === id) ?? list[0] ?? null, loaded: r.loaded, failed: r.failed }; }
export const useCaster = () => useSyncExternalStore(caster.subscribe, caster.state, caster.state);
export const KanalSec = ({ list, ch }: { list: Channel[]; ch: Channel | null }) => <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}>{list.map((x) => <Pill key={x.id} title={x.name} on={x.id === ch?.id} dot={!!x.stream} onPress={() => setKanal(x.id)} />)}</ScrollView>;
const VU = ({ v }: { v: number }) => <Row gap={3}>{Array.from({ length: 28 }, (_, i) => <View key={i} style={{ flex: 1, height: 22, borderRadius: 2, backgroundColor: i / 28 < v ? (i < 19 ? c.green : i < 25 ? '#e6c25f' : c.red) : '#26365c' }} />)}</Row>;
type Istek = { id: number; author_name: string; body: string; created_at: string };

export function YayinScreen() {
  const { list, ch, loaded, failed } = useKanal(); const s = ch?.stream ?? null; const toast = useToast(); const cast = useCaster(); useTick(1000, !!s);
  const [title, setTitle] = useState(''); const [host, setHost] = useState(''); const [add, setAdd] = useState(false); const [yt, setYt] = useState(''); const [ytOpen, setYtOpen] = useState(false);
  const tracks = useLoad(() => q<Track[]>(db.from('radio_tracks').select('*').order('created_at', { ascending: false }).limit(1000)));
  const istek = useLoad(async () => (ch ? await q<Istek[]>(db.from('radio_requests').select('id,author_name,body,created_at').eq('channel_id', ch.id).eq('status', 'new').order('id', { ascending: false }).limit(30)) : []), [ch?.id]);
  const { reload } = istek; const id = ch?.id;
  useEffect(() => { if (!id) return; const x = db.channel('istek-' + id).on('postgres_changes', { event: '*', schema: 'public', table: 'radio_requests', filter: `channel_id=eq.${id}` }, () => void reload()).subscribe(); return () => { void db.removeChannel(x); }; }, [id, reload]);
  const act = async (f: () => Promise<unknown>) => { await f(); await refresh(); };
  const micOff = async () => { if (cast.on) await caster.stop(); };
  const mic = async (sid: string) => { try { await caster.start(sid); } catch (e) { if ((e as Error).message === 'mikrofon-izni') throw Object.assign(new Error(), { message: 'mikrofon-izni' }); throw e; } };
  const start = async (mode: 'mic' | 'music') => { if (!ch) return; if (title.trim().length < 2) return toast('Yayına bir başlık yaz.', true); const sid = await rpc<string>('stream_start', { p_channel: ch.id, p_title: title, p_host: host, p_mode: mode }); try { if (mode === 'mic') await mic(sid); else setAdd(true); } catch (e) { await rpc('stream_end', { p_stream: sid }); throw e; } finally { await refresh(); } };
  if (!loaded) return <Screen title="Yayın masası"><Loading /></Screen>;
  if (!ch) return <Screen title="Yayın masası"><Empty icon="broadcast" title={failed ? 'Sunucuya ulaşılamadı' : 'Yayın yetkin olan kanal yok'} sub={failed ? undefined : 'Baş yöneticiden sana kanal atamasını iste.'} /></Screen>;
  const np = nowPlaying(ch); const nq = np && s ? [...s.queue.slice(np.index), ...(s.queue_loop ? s.queue.slice(0, np.index) : [])] : s?.queue ?? []; const live = !!s && s.status === 'live';
  const micHere = cast.on && s?.mode === 'mic';
  return <Screen title="Yayın masası" onRefresh={() => Promise.all([refresh(), tracks.reload(), istek.reload()])} right={s ? <Live text={s.status === 'paused' ? 'ARA' : 'YAYINDA'} /> : undefined}>
    <KanalSec list={list} ch={ch} />
    {!s ? <Card gold style={{ gap: 11 }}><T w={700} s={17}>{ch.name} şu an kapalı</T><Field placeholder="Yayın başlığı" value={title} onChangeText={setTitle} maxLength={100} /><Field placeholder="Sunan (isteğe bağlı)" value={host} onChangeText={setHost} maxLength={60} />
      {caster.supported ? <Btn icon="microphone" title="Mikrofonla yayına başla" onPress={() => start('mic').catch((e) => { toast((e as Error).message === 'mikrofon-izni' ? 'Yayın için mikrofon izni vermelisin.' : hata(e), true); })} /> : null}<Btn kind={caster.supported ? 'line' : 'gold'} icon="music-notes" title="DJ olarak başla" onPress={() => start('music')} /></Card> : <>
      <Card gold style={{ gap: 12 }}><Between><View style={{ flex: 1 }}><T w={700} s={17}>{s.title}</T><Mut>{ch.listeners} kişi dinliyor{s.host ? ` · ${s.host}` : ''}</Mut></View><T w={700} s={19}>{mmss(serverNow() - Date.parse(s.started_at))}</T></Between>
        {s.mode === 'mic' ? <><VU v={micHere ? cast.level : 0} /><Mut>{micHere ? (cast.error ?? (cast.weak ? `İnternet zayıf, ${cast.pending} parça bekliyor` : cast.sent > 1 ? 'Sesin yayında. Dinleyiciye 10-20 saniye gecikmeyle ulaşır.' : 'Yayın hazırlanıyor')) : 'Mikrofon bu telefonda kapalı.'}</Mut></> :
          s.mode === 'youtube' ? <Row><Icon n="youtube-logo" k={c.red} /><T style={{ flex: 1 }}>YouTube videosu yayında</T></Row> :
            np ? <View style={{ gap: 7 }}><Row><Icon n="music-notes" k={c.gold} /><View style={{ flex: 1 }}><T w={600} numberOfLines={1}>{np.item.title}</T>{np.item.artist ? <Mut>{np.item.artist}</Mut> : null}</View><Mut>{mmss(np.item.ms - np.offsetMs)}</Mut></Row><View style={{ height: 5, borderRadius: 3, backgroundColor: '#26365c' }}><View style={{ height: 5, borderRadius: 3, width: `${(np.offsetMs / np.item.ms) * 100}%`, backgroundColor: c.gold }} /></View></View> : <Mut>Sırada parça yok. Dinleyiciler sessizlik duyuyor.</Mut>}
        <Row gap={8}>
          {caster.supported ? (micHere ? <Btn small kind="line" icon="music-notes" title="Müziğe dön" style={{ flex: 1 }} onPress={() => act(async () => { await micOff(); await rpc('stream_mode', { p_stream: s.id, p_mode: 'music' }); })} /> : <Btn small icon="microphone" title="Mikrofonu aç" style={{ flex: 1 }} onPress={() => act(() => mic(s.id)).catch((e) => toast((e as Error).message === 'mikrofon-izni' ? 'Yayın için mikrofon izni vermelisin.' : hata(e), true))} />) : null}
          {s.mode !== 'music' && !micHere ? <Btn small kind="line" icon="music-notes" title="Müziğe dön" style={{ flex: 1 }} onPress={() => act(() => rpc('stream_mode', { p_stream: s.id, p_mode: 'music' }))} /> : null}
          <Btn small kind="line" icon="youtube-logo" title="YouTube" style={{ flex: 1 }} onPress={() => setYtOpen(true)} /></Row>
        <Row gap={8}><Btn small kind="line" icon={live ? 'pause' : 'play'} title={live ? 'Ara ver' : 'Devam et'} style={{ flex: 1 }} onPress={() => act(async () => { if (live) await micOff(); await rpc('stream_pause', { p_stream: s.id, p_paused: live }); })} /><Btn small kind="red" icon="stop" title="Yayını bitir" style={{ flex: 1 }} onPress={() => sor('Yayın bitsin mi?', 'Dinleyiciler için yayın kapanır.', 'Yayını bitir', () => { void act(async () => { await micOff(); await rpc('stream_end', { p_stream: s.id }); }).catch((e) => toast(hata(e), true)); })} /></Row></Card>
      <Between><H s={17}>DJ sırası</H><Row gap={0}><IconBtn n="skip-forward" label="Sonraki parça" disabled={!nq.length || s.mode !== 'music'} onPress={() => void act(() => rpc('dj_edit', { p_stream: s.id, p_action: 'skip' })).catch((e) => toast(hata(e), true))} /><IconBtn n="list-plus" label="Arşivden ekle" onPress={() => setAdd(true)} /></Row></Between>
      <Toggle title="Döngü" sub="Sıra bitince baştan çalar. Uygulamayı kapatsan da yayın sürer." value={s.queue_loop} onChange={() => void act(() => rpc('dj_edit', { p_stream: s.id, p_action: 'loop' })).catch((e) => toast(hata(e), true))} />
      {nq.length ? <Card style={{ paddingVertical: 4 }}>{nq.slice(0, 60).map((x, i) => <Row key={x.k} style={{ minHeight: 48 }}><View style={{ width: 24 }}>{i === 0 && np ? <Icon n="play" s={14} k={c.goldL} /> : <T w={700} k={c.mut} s={13}>{i + 1}</T>}</View><T style={{ flex: 1 }} numberOfLines={1}>{x.title}</T><Mut>{mmss(x.ms)}</Mut>{i === 0 && np ? null : <IconBtn n="x" s={16} k={c.mut} label="Sıradan çıkar" onPress={() => void act(() => rpc('dj_edit', { p_stream: s.id, p_action: 'remove', p_key: x.k })).catch((e) => toast(hata(e), true))} />}</Row>)}</Card> : <Empty icon="queue" title="Sıra boş" action={<Btn small icon="plus" title="Arşivden ekle" onPress={() => setAdd(true)} />} />}
    </>}
    <Between><H s={17}>İstek ilahiler</H><Mut>{istek.data?.length ?? 0} yeni</Mut></Between>
    {istek.data?.length ? istek.data.map((x) => <Card key={x.id}><Between><T w={700} k={c.goldL}>{x.author_name}</T><Mut>{ago(x.created_at)}</Mut></Between><T style={{ marginVertical: 7 }}>{x.body}</T><Row gap={8}>{s ? <Btn small title="Arşivde ara" icon="magnifying-glass" onPress={() => { setSearch(x.body, x.id); setAdd(true); }} /> : null}<Btn small kind="text" title="Kaldır" onPress={async () => { await rpc('song_request_set', { p_id: x.id, p_status: 'dismissed' }); await istek.reload(); }} /></Row></Card>) : <Mut>Dinleyiciler “İlahi iste” dediğinde burada görünür.</Mut>}
    <AddSheet open={add} onClose={() => { setAdd(false); setSearch('', null); }} tracks={tracks.data ?? []} stream={s?.id ?? null} playing={s?.mode === 'music' && !!np} done={async (rid) => { if (rid) { await rpc('song_request_set', { p_id: rid, p_status: 'queued' }); await istek.reload(); } await refresh(); }} beforeNow={micOff} />
    <Sheet open={ytOpen} onClose={() => setYtOpen(false)} title="YouTube'dan aç"><Field placeholder="YouTube bağlantısı" value={yt} onChangeText={setYt} autoCapitalize="none" /><Mut>Video, dinleyicinin uygulamasında YouTube'un kendi oynatıcısında aynı anda açılır. Telefon kilitliyken çalmaz.</Mut><Btn title="Yayına al" onPress={async () => { const v = youtubeId(yt); if (!v) return toast('Geçerli bir YouTube bağlantısı yapıştır.', true); await act(async () => { await micOff(); await rpc('stream_mode', { p_stream: s!.id, p_mode: 'youtube', p_youtube: v }); }); setYt(''); setYtOpen(false); }} /></Sheet>
  </Screen>;
}
let sText = '', sReq: number | null = null; const setSearch = (t: string, r: number | null) => { sText = t; sReq = r; };
export const fold = (x: string) => x.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
function AddSheet({ open, onClose, tracks, stream, playing, done, beforeNow }: { open: boolean; onClose: () => void; tracks: Track[]; stream: string | null; playing: boolean; done: (r: number | null) => Promise<void>; beforeNow: () => Promise<void> }) {
  const toast = useToast(); const [s, setS] = useState(''); const [k, setK] = useState<string | null>(null); useEffect(() => { if (open) setS(sText); }, [open]);
  const words = fold(s).split(/\s+/).filter((w) => w.length > 1); const list = tracks.filter((t) => !k || t.category === k).map((t) => ({ t, n: words.filter((w) => fold(`${t.title} ${t.artist ?? ''}`).includes(w)).length })).filter((x) => !words.length || x.n > 0).sort((a, b) => b.n - a.n).map((x) => x.t);
  const add = async (t: Track, a: 'now' | 'next' | 'add') => { if (!stream) return; if (a === 'now') await beforeNow(); await rpc('dj_add', { p_stream: stream, p_track: t.id, p_action: a }); await done(sReq); sReq = null; toast(a === 'now' ? 'Çalıyor.' : a === 'next' ? 'Sıradaki parça oldu.' : 'Sıraya eklendi.'); };
  return <Sheet open={open} onClose={onClose} title="Arşivden ekle"><Field icon="magnifying-glass" placeholder="Parça ara" value={s} onChangeText={setS} /><Row style={{ flexWrap: 'wrap' }} gap={7}><Pill title="Hepsi" on={!k} onPress={() => setK(null)} />{KAT.map(([a, b]) => <Pill key={a} title={b} on={k === a} onPress={() => setK(a)} />)}</Row>
    {list.length > 1 ? <Btn kind="line" icon="play" title={`Listeyi çal (${Math.min(list.length, 300)} parça)`} onPress={async () => { if (!stream) return; await beforeNow(); await rpc('dj_play', { p_stream: stream, p_tracks: list.slice(0, 300).map((t) => t.id), p_loop: true }); await done(null); onClose(); }} /> : null}
    {!list.length ? <Empty icon="music-notes" title={tracks.length ? 'Eşleşen parça yok' : 'Arşiv boş'} sub={tracks.length ? undefined : 'Önce Arşiv sekmesinden MP3 yükle.'} /> : list.slice(0, 80).map((t) => <View key={t.id} style={{ borderBottomWidth: 1, borderColor: '#22325c', paddingBottom: 8, gap: 6 }}><Between><T w={600} style={{ flex: 1 }} numberOfLines={2}>{t.title}</T><Mut>{mmss(t.duration_ms)}</Mut></Between><Row gap={7}><Btn small icon="play" title="Çal" onPress={() => add(t, 'now')} />{playing ? <Btn small kind="line" title="Sıradaki" onPress={() => add(t, 'next')} /> : null}<Btn small kind="line" icon="plus" title="Sona ekle" onPress={() => add(t, 'add')} /></Row></View>)}</Sheet>;
}
