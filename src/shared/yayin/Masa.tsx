import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { db, hata, q, rpc } from '../api';
import type { IconName } from '../icons';
import { youtubeId } from '../queue';
import { nowPlaying, refresh, serverNow, setMasa, type Channel } from '../radio';
import { sor } from '../sor';
import { useLoad, useTick } from '../useLoad';
import { ago, Between, Btn, c, Card, Field, H, Icon, IconBtn, Live, mmss, Mut, Row, Screen, Sheet, T, Toggle, useToast } from '../ui';
import { Konsol } from '../studyo/Konsol';
import { destek } from '../studyo/motor';
import { caster } from './caster';
import { ArsivSheet, djEkle, KuranSheet, TelefondanSheet } from './Ekle';

export const useCaster = () => useSyncExternalStore(caster.subscribe, caster.state, caster.state);
const VU = ({ v }: { v: number }) => <Row gap={3}>{Array.from({ length: 28 }, (_, i) => <View key={i} style={{ flex: 1, height: 22, borderRadius: 2, backgroundColor: i / 28 < v ? (i < 19 ? c.green : i < 25 ? '#e6c25f' : c.red) : '#26365c' }} />)}</Row>;
const Buyuk = ({ n, t, s, on }: { n: IconName; t: string; s: string; on: () => void }) => <Pressable accessibilityRole="button" accessibilityLabel={t} onPress={on} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: '#a9853f', backgroundColor: pressed ? '#223668' : '#17284f' })}><View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }}><Icon n={n} s={25} k={c.ink} /></View><View style={{ flex: 1 }}><T w={700} s={17}>{t}</T><Mut>{s}</Mut></View></Pressable>;
type Istek = { id: number; author_name: string; body: string; created_at: string };

type MasaP = { ch: Channel; ust?: React.ReactNode; back?: () => void; staff: boolean; arsivAc?: () => void; sag?: React.ReactNode; profil?: () => void };
/** Yayın masası. Telefonda yayın stüdyosu (ses mikseri), bilgisayarda sade masa açılır. */
export const Masa = (p: MasaP) => (destek ? <Konsol {...p} /> : <SadeMasa {...p} />);
/** Sade masa: dosyadan çal, hazır Kur'an, YouTube, istekler. */
function SadeMasa({ ch, ust, back, staff, arsivAc, sag }: MasaP) {
  useEffect(() => { setMasa(ch.id); void refresh(); return () => setMasa(null); }, [ch.id]);
  const s = ch.stream && !ch.stream.is_auto ? ch.stream : null; const toast = useToast(); const cast = useCaster(); useTick(1000, !!s);
  const [title, setTitle] = useState(`${ch.name} yayını`); const [sheet, setSheet] = useState<'tel' | 'kuran' | 'arsiv' | 'yt' | null>(null); const [yt, setYt] = useState(''); const [req, setReq] = useState<{ id: number; body: string } | null>(null); const [micHata, setMicHata] = useState<string | null>(null);
  const istek = useLoad(() => q<Istek[]>(db.from('radio_requests').select('id,author_name,body,created_at').eq('channel_id', ch.id).eq('status', 'new').order('id', { ascending: false }).limit(30)), [ch.id]); const { reload } = istek;
  useEffect(() => { const x = db.channel('istek-' + Math.random()).on('postgres_changes', { event: '*', schema: 'public', table: 'radio_requests', filter: `channel_id=eq.${ch.id}` }, () => void reload()).subscribe(); return () => { void db.removeChannel(x); }; }, [ch.id, reload]);
  const act = async (f: () => Promise<unknown>) => { await f(); await refresh(); };
  const run = (f: () => Promise<unknown>) => void act(f).catch((e) => toast(hata(e), true));
  const micOff = async () => { if (cast.on) await caster.stop(); };
  /** Yayın kapalıysa açar, kimliğini döndürür. Aynı anda iki kez açılmaz. */
  const acik = React.useRef<Promise<string> | null>(null); const son = React.useRef<string | null>(null); son.current = s?.id ?? null;
  const ensure = (mode: 'mic' | 'music') => { if (son.current) return Promise.resolve(son.current); acik.current ??= rpc<string>('stream_start', { p_channel: ch.id, p_title: title.trim().length > 1 ? title : `${ch.name} yayını`, p_mode: mode }).then(async (id) => { son.current = id; await refresh(); return id; }).finally(() => { acik.current = null; }); return acik.current; };
  const ekle = async (ids: string[], how: 'now' | 'next' | 'add', loop?: boolean) => {
    const id = await ensure('music'); if (how === 'now' || ids.length > 1) await micOff(); await djEkle(id, ids, how, loop); if (how !== 'now' && ids.length === 1 && !cast.on && s?.mode !== 'music') await rpc('stream_mode', { p_stream: id, p_mode: 'music' });
    if (req) { await rpc('song_request_set', { p_id: req.id, p_status: 'queued' }); setReq(null); await reload(); } await refresh();
  };
  const mic = async () => { setMicHata(null); const yeni = !son.current; const id = await ensure('mic'); try { await caster.start(id); } catch (e) { const m = hata(e); setMicHata(m.startsWith('Bir sorun') ? `Mikrofon açılamadı, tekrar dokun. (${String((e as Error)?.message ?? e).slice(0, 90)})` : m); if (yeni) await rpc('stream_end', { p_stream: id }); throw e; } finally { await refresh(); } };
  const np = nowPlaying(ch.stream?.is_auto ? null : ch); const nq = np && s ? [...s.queue.slice(np.index), ...(s.queue_loop ? s.queue.slice(0, np.index) : [])] : s?.queue ?? []; const live = !!s && s.status === 'live'; const micHere = cast.on && s?.mode === 'mic';
  const secenek = <View style={{ gap: 10 }}><Buyuk n="music-notes" t={Platform.OS === 'web' ? 'Bilgisayardan ilahi çal' : 'Telefondan ilahi çal'} s={Platform.OS === 'web' ? 'Birden fazla dosya seçebilirsin' : 'Dosya ya da bütün klasörü seç'} on={() => setSheet('tel')} /><Buyuk n="book-open-text" t="Hazır Kur'an listesi" s="114 sure, yükleme gerekmez" on={() => setSheet('kuran')} />{caster.supported && !micHere ? <Buyuk n="microphone" t="Mikrofonla konuş" s={s ? 'Müzik durur, sen konuşursun' : 'Sesin canlı yayınlanır'} on={() => run(mic)} /> : null}{micHata && !micHere ? <Row gap={8}><Icon n="warning-circle" s={18} k={c.red} /><T s={14} style={{ flex: 1 }}>{micHata}</T></Row> : null}</View>;
  return <Screen title="Yayın masası" back={back} onRefresh={() => Promise.all([refresh(), istek.reload()])} right={<Row gap={2}>{s ? <Live text={s.status === 'paused' ? 'ARA' : 'YAYINDA'} /> : null}{sag}</Row>}>
    {ust}
    {!s ? <><Card gold style={{ gap: 9 }}><T w={700} s={17}>{ch.stream?.is_auto || ch.fallback_url ? `${ch.name} kendi kendine çalıyor` : `${ch.name} şu an kapalı`}</T><Mut>{ch.stream?.is_auto ? 'Dinleyicilerin istediği ilahiler çalıyor. Sen başlayınca durur, bitirince geri gelir.' : ch.fallback_url ? 'Dinleyiciler kesintisiz tilavet duyuyor. Sen başlayınca senin yayınına geçerler.' : 'Aşağıdakilerden birine dokun, yayın hemen başlar.'}</Mut><Field placeholder="Yayının adı" value={title} onChangeText={setTitle} maxLength={100} /></Card>{secenek}</> : <>
      <Card gold style={{ gap: 12 }}><Between><View style={{ flex: 1 }}><T w={700} s={17}>{s.title}</T><Mut>{ch.listeners} kişi dinliyor{s.host ? ` · ${s.host}` : ''}</Mut></View><T w={700} s={19}>{mmss(serverNow() - Date.parse(s.started_at))}</T></Between>
        {s.mode === 'mic' ? <><VU v={micHere ? cast.level : 0} /><Mut>{micHere ? (cast.error ?? (cast.weak ? `İnternet zayıf, ${cast.pending} parça bekliyor` : cast.sent > 1 ? cast.not ?? 'Sesin yayında. Dinleyiciye 10-20 saniye gecikmeyle ulaşır.' : 'Yayın hazırlanıyor')) : 'Mikrofon bu telefonda kapalı.'}</Mut></> :
          s.mode === 'youtube' ? <Row><Icon n="youtube-logo" k={c.red} /><T style={{ flex: 1 }}>YouTube videosu yayında</T></Row> :
            np ? <View style={{ gap: 7 }}><Row><Icon n="music-notes" k={c.gold} /><View style={{ flex: 1 }}><T w={600} numberOfLines={1}>{np.item.title}</T>{np.item.artist ? <Mut>{np.item.artist}</Mut> : null}</View><Mut>{mmss(np.item.ms - np.offsetMs)}</Mut></Row><View style={{ height: 5, borderRadius: 3, backgroundColor: '#26365c' }}><View style={{ height: 5, borderRadius: 3, width: `${(np.offsetMs / np.item.ms) * 100}%`, backgroundColor: c.gold }} /></View></View> : <Mut>Şu an ses yok. Aşağıdan ilahi ya da sure seç.</Mut>}
        {s.mode !== 'music' && s.queue.length ? <Btn small kind="line" icon="music-notes" title="Müziğe dön" onPress={() => act(async () => { await micOff(); await rpc('stream_mode', { p_stream: s.id, p_mode: 'music' }); })} /> : null}
        <Row gap={8}><Btn small kind="line" icon={live ? 'pause' : 'play'} title={live ? 'Ara ver' : 'Devam et'} style={{ flex: 1 }} onPress={() => act(async () => { if (live) await micOff(); await rpc('stream_pause', { p_stream: s.id, p_paused: live }); })} /><Btn small kind="red" icon="stop" title="Yayını bitir" style={{ flex: 1 }} onPress={() => sor('Yayın bitsin mi?', 'Dinleyiciler için yayın kapanır.', 'Yayını bitir', () => run(async () => { await micOff(); await rpc('stream_end', { p_stream: s.id }); }))} /></Row></Card>
      {secenek}
      <Between><H s={17}>Sıradakiler</H><IconBtn n="skip-forward" label="Sonraki parça" disabled={!nq.length || s.mode !== 'music'} onPress={() => run(() => rpc('dj_edit', { p_stream: s.id, p_action: 'skip' }))} /></Between>
      {nq.length ? <><Card style={{ paddingVertical: 4 }}>{nq.slice(0, 60).map((x, i) => <Row key={x.k} style={{ minHeight: 48 }}><View style={{ width: 24 }}>{i === 0 && np ? <Icon n="play" s={14} k={c.goldL} /> : <T w={700} k={c.mut} s={13}>{i + 1}</T>}</View><T style={{ flex: 1 }} numberOfLines={1}>{x.title}</T><Mut>{mmss(x.ms)}</Mut>{i === 0 && np ? null : <IconBtn n="x" s={16} k={c.mut} label="Sıradan çıkar" onPress={() => run(() => rpc('dj_edit', { p_stream: s.id, p_action: 'remove', p_key: x.k }))} />}</Row>)}</Card>
        <Toggle title="Bitince baştan çal" sub="Uygulamayı kapatsan da yayın sürer." value={s.queue_loop} onChange={() => run(() => rpc('dj_edit', { p_stream: s.id, p_action: 'loop' }))} /></> : <Mut>Sırada parça yok.</Mut>}
    </>}
    <Row gap={8}><Btn small kind="line" icon="queue" title="Yüklediklerim" style={{ flex: 1 }} onPress={() => setSheet('arsiv')} /><Btn small kind="line" icon="youtube-logo" title="YouTube" style={{ flex: 1 }} onPress={() => setSheet('yt')} /></Row>{arsivAc ? <Btn small kind="text" title="Dosyalarımı düzenle" onPress={arsivAc} /> : null}
    <Between><H s={17}>İstekler</H><Mut>{istek.data?.length ?? 0} yeni</Mut></Between>
    {istek.data?.length ? istek.data.map((x) => <Card key={x.id}><Between><T w={700} k={c.goldL}>{x.author_name}</T><Mut>{ago(x.created_at)}</Mut></Between><T style={{ marginVertical: 7 }}>{x.body}</T><Row gap={8}><Btn small title="Bul ve çal" icon="magnifying-glass" onPress={() => { setReq(x); setSheet('arsiv'); }} /><Btn small kind="text" title="Kaldır" onPress={async () => { await rpc('song_request_set', { p_id: x.id, p_status: 'dismissed' }); await reload(); }} /></Row></Card>) : <Mut>Dinleyiciler “İlahi iste” dediğinde burada görünür.</Mut>}
    <TelefondanSheet open={sheet === 'tel'} onClose={() => setSheet(null)} staff={staff} ekle={ekle} done={refresh} /><KuranSheet open={sheet === 'kuran'} onClose={() => setSheet(null)} ekle={ekle} />
    <ArsivSheet open={sheet === 'arsiv'} onClose={() => { setSheet(null); setReq(null); }} ekle={ekle} ara={req?.body ?? ''} telefon={() => setSheet('tel')} />
    <Sheet open={sheet === 'yt'} onClose={() => setSheet(null)} title="YouTube'dan aç"><Field placeholder="YouTube bağlantısı" value={yt} onChangeText={setYt} autoCapitalize="none" /><Mut>Video, dinleyicinin uygulamasında YouTube'un kendi oynatıcısında aynı anda açılır. Telefon kilitliyken çalmaz.</Mut><Btn title="Yayına al" onPress={async () => { const v = youtubeId(yt); if (!v) return toast('Geçerli bir YouTube bağlantısı yapıştır.', true); await act(async () => { const id = await ensure('music'); await micOff(); await rpc('stream_mode', { p_stream: id, p_mode: 'youtube', p_youtube: v }); }); setYt(''); setSheet(null); }} /></Sheet>
  </Screen>;
}
