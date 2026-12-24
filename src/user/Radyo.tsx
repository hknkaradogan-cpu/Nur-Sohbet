import React, { useState } from 'react';
import { FlatList, Image, ScrollView, useWindowDimensions, View } from 'react-native';
import { db, hata, q, rpc } from '../shared/api';
import { useAuth } from '../shared/auth';
import { KIND, useChat, type Msg } from '../shared/chat';
import { enIyi, nowPlaying, onAir, radio, refresh, resmi, useRadio, type Channel } from '../shared/radio';
import { gorselKaynak, Resim } from '../shared/studyo/gorseller';
import { fold } from '../shared/yayin/Ekle';
import { useLoad, useTick } from '../shared/useLoad';
import { Between, Btn, c, Card, Empty, Field, H, Icon, IconBtn, Live, Loading, mmss, Mut, Pill, Row, Screen, Sheet, T, useToast, Wave } from '../shared/ui';
import { HediyeSheet } from '../shared/Hediye';
import { YouTube } from '../shared/YouTube';
import { useNav } from './nav';
import { DuaForm, PHASE, PlayBtn, ReportSheet, titleOf, useMember, fazYazi, sessizMi } from './parts';
import { setPref, usePrefs } from './store';

type Parca = { id: string; title: string; artist: string | null; duration_ms: number };
/** İstek radyosu: dinleyici arşivden seçer, parça kendiliğinden sıraya girer. */
function IstekSheet({ ch, open, onClose }: { ch: Channel; open: boolean; onClose: () => void }) {
  const toast = useToast(); const [s, setS] = useState(''); const l = useLoad(async () => (open ? await q<Parca[]>(db.from('radio_tracks').select('id,title,artist,duration_ms').eq('shared', true).eq('category', ch.auto_category!).order('title').limit(1000)) : null), [open, ch.id]);
  const list = (l.data ?? []).filter((t) => !s || fold(`${t.title} ${t.artist ?? ''}`).includes(fold(s)));
  return <Sheet open={open} onClose={onClose} title="İlahini seç">{!l.data ? (l.error ? <Mut>{l.error}</Mut> : <Loading />) : !l.data.length ? <Empty icon="music-notes" title="Listeye henüz ilahi eklenmedi" sub="Aşağıdan ilahinin adını yazıp isteyebilirsin." /> : <><Field icon="magnifying-glass" placeholder="İlahi ara" value={s} onChangeText={setS} />
    {list.slice(0, 120).map((t) => <Between key={t.id} style={{ borderBottomWidth: 1, borderColor: '#22325c', paddingBottom: 6 }}><View style={{ flex: 1 }}><T w={600}>{t.title}</T><Mut>{[t.artist, mmss(t.duration_ms)].filter(Boolean).join(' · ')}</Mut></View><Btn small icon="plus" title="İste" onPress={async () => { const n = await rpc<number>('istek_cal', { p_channel: ch.id, p_track: t.id }); toast(n === 0 ? 'İsteğin DJ\'ye iletildi.' : n === 1 ? 'Sıradaki ilahi seninki.' : `Sıraya alındı, önünde ${n - 1} istek var.`); onClose(); await refresh(); }} /></Between>)}</>}<YazIste ch={ch} done={onClose} /></Sheet>;
}
function YazIste({ ch, done }: { ch: Channel; done: () => void }) { const toast = useToast(); const [t, setT] = useState(''); return <><Mut>Listede yoksa adını yaz, yayın masasına iletelim.</Mut><Field placeholder="İlahi ya da sure adı" value={t} onChangeText={setT} maxLength={200} /><Btn kind="line" title="İsteği gönder" onPress={async () => { if (t.trim().length < 2) return; await rpc('song_request', { p_channel: ch.id, p_body: t }); setT(''); done(); toast('İsteğin yayın masasına ulaştı.'); }} /></>; }

/** Bir kanalı dinleme ekranı: oynatıcı, istek, sohbet. Resmî radyo ve üye kanalları aynı ekranı kullanır. */
export function Dinle({ ch, ust, baslik, back, right, alt }: { ch: Channel; ust?: React.ReactNode; baslik: string; back?: () => void; right?: React.ReactNode; alt?: React.ReactNode }) {
  const r = useRadio(); const mine = r.current === ch.id; const on = mine && r.on; const phase = mine ? r.phase : 'kapali'; const chat = useChat(ch.id); const auth = useAuth(); const uid = auth.session?.user.id; const member = useMember(); const toast = useToast(); const nav = useNav(); const pref = usePrefs(); const sahip = !!uid && ch.owner_id === uid;
  const [text, setText] = useState(''); const [yaziyor, setYaziyor] = useState(false); const [kind, setKind] = useState('mesaj'); const [dua, setDua] = useState(false); const [song, setSong] = useState(false); const [hediye, setHediye] = useState(false); const [sel, setSel] = useState<Msg | null>(null); const [rep, setRep] = useState<{ type: string; id: string } | null>(null);
  const L = useWindowDimensions().height < 940 ? 122 : 170; // küçük ekranda sohbete yer kalsın
  const gorsel = ch.stream?.status === 'live' ? gorselKaynak(ch.stream.gorsel) : null; const studyo = ch.stream?.mode === 'mic' && ch.stream.status === 'live';
  const np = nowPlaying(ch); useTick(1000, phase === 'caliyor' && !!np); const next = np ? ch.stream!.queue.slice(np.index + 1).filter((x) => x.by).slice(0, 3) : [];
  const msgs = chat.msgs.filter((m) => !m.user_id || !pref.blocked.includes(m.user_id));
  const send = () => member('Sohbete yazmak için üye ol.', () => { const b = text; if (!b.trim()) return; setText(''); rpc('radio_send', { p_channel: ch.id, p_body: b, p_kind: kind }).then(() => setKind('mesaj')).catch((e) => { setText(b); toast(hata(e), true); }); });
  const mod = (a: string, t: string, m?: number) => async () => { const x = sel!; setSel(null); await rpc('radio_moderate', { p_message: x.id, p_action: a, ...(m ? { p_minutes: m } : {}) }); toast(t); };
  const head = <View style={{ gap: 13, paddingBottom: 10 }}>{ust}
    {ch.stream?.mode === 'youtube' && ch.stream.youtube_id && ch.stream.status === 'live' ? <YouTube id={ch.stream.youtube_id} at={ch.stream.youtube_at} /> :
      gorsel ? <Resim etiket="Yayında paylaşılan görsel" src={gorsel} style={{ borderRadius: 15, borderWidth: 1, borderColor: '#a9853f' }} /> :
      <View style={{ height: L + 14, alignItems: 'center', justifyContent: 'center' }}><View style={{ position: 'absolute', left: -18, right: -18 }}><Wave on={phase === 'caliyor' && !sessizMi(ch)} n={44} /></View>
        <View style={{ width: L, height: L, borderRadius: L / 2, borderWidth: 4, borderColor: c.gold, backgroundColor: '#122450', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}><Image source={ch.logo_url ? { uri: ch.logo_url } : require('../../assets/mark.png')} style={ch.logo_url ? { width: L, height: L } : { width: L * 0.64, height: L * 0.64 }} /></View></View>}
    {studyo ? <Row gap={6} style={{ alignSelf: 'center', marginTop: gorsel ? -26 : 0, backgroundColor: ch.stream?.mik_acik ? '#127a40' : '#0a1740', borderWidth: 1, borderColor: ch.stream?.mik_acik ? '#59e08c' : '#3a66d9', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4 }}><Icon n={ch.stream?.mik_acik ? 'microphone' : 'microphone-slash'} s={15} /><T w={600} s={12.5}>{ch.stream?.mik_acik ? 'Yayıncının mikrofonu açık' : 'Yayıncının mikrofonu kapalı'}</T></Row> : null}
    <View style={{ alignItems: 'center', gap: 3 }}><Row>{onAir(ch) ? <Live /> : null}<T w={700} s={18} style={{ textAlign: 'center', flexShrink: 1 }}>{titleOf(ch) ?? ch.name}</T></Row>
      <Mut>{[np?.item.by ? `${np.item.by} istedi` : np?.item.artist ?? ch.stream?.host, `${ch.listeners} dinleyici`].filter(Boolean).join(' · ')}</Mut>
      <Mut>{r.failed ? 'Sunucuya ulaşılamadı. Tekrar deneniyor.' : phase === 'caliyor' && np ? `${mmss(np.offsetMs)} / ${mmss(np.item.ms)}` : on ? fazYazi(ch, phase) : onAir(ch) ? PHASE.kapali : 'Şu an yayın yok'}</Mut></View>
    <Row style={{ justifyContent: 'center' }} gap={26}>{ch.owner_id ? null : <IconBtn n="skip-back" s={27} label="Önceki kanal" onPress={() => radio.step(-1)} />}<PlayBtn id={ch.id} />{ch.owner_id ? null : <IconBtn n="skip-forward" s={27} label="Sonraki kanal" onPress={() => radio.step(1)} />}</Row>
    {next.length ? <Card style={{ gap: 4 }}><T w={700} s={13} k={c.goldL}>Sıradaki istekler</T>{next.map((x) => <T key={x.k} s={14} numberOfLines={1}>{x.title}, {x.by}</T>)}</Card> : null}
    <Row gap={8}><Btn small kind={ch.auto_category ? 'gold' : 'line'} icon="music-notes" title={ch.auto_category ? 'İlahini seç' : 'İlahi iste'} style={{ flex: 1 }} onPress={() => member('İlahi istemek için üye ol.', () => setSong(true))} />{ch.owner_id ? null : <Btn small kind="line" icon="hands-praying" title="Dua iste" style={{ flex: 1 }} onPress={() => member('Dua isteği göndermek için üye ol.', () => setDua(true))} />}</Row>
    <Between><T w={700} k={c.goldL}>Sohbet</T><Row gap={0}><IconBtn n={r.volume > 0 ? 'speaker-simple-high' : 'speaker-simple-slash'} label={r.volume > 0 ? 'Sesi kapat' : 'Sesi aç'} s={20} onPress={() => radio.volume(r.volume > 0 ? 0 : 1)} />{ch.owner_id ? <IconBtn n="flag" label="Kanalı şikâyet et" s={19} k="#8390ab" onPress={() => member('Şikâyet göndermek için üye ol.', () => setRep({ type: 'channel', id: ch.id }))} /> : <IconBtn n="calendar-dots" label="Yayın akışı" s={20} onPress={() => nav.navigate('Akis')} />}</Row></Between>
  </View>;
  return <Screen title={baslik} back={back} right={right} scroll={false} footer={alt}>
    <FlatList data={msgs} keyExtractor={(m) => String(m.id)} ListHeaderComponent={head} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 10 }}
      ListEmptyComponent={<Empty icon="chats-circle" title={chat.error ? 'Sohbet yüklenemedi' : 'Henüz mesaj yok'} sub={chat.error ? 'Bağlantını kontrol et.' : 'İlk selamı sen ver.'} />}
      renderItem={({ item: m }) => <View style={{ flexDirection: 'row', gap: 6, paddingVertical: 5, ...(m.kind === 'hediye' ? { backgroundColor: '#3b2c0899', borderRadius: 10, paddingHorizontal: 8, marginVertical: 2 } : {}) }}><T style={{ flex: 1 }} onLongPress={() => m.user_id !== uid && setSel(m)}><T w={700} k={m.user_id === ch.owner_id && ch.owner_id ? '#8fe0ae' : c.goldL}>{m.author_name} </T>{KIND[m.kind] ? <T k="#8fd0e0" s={13}>{KIND[m.kind]}: </T> : null}{m.body}</T>{m.on_air ? <Icon n="broadcast" k={c.gold} s={18} /> : null}
        {m.user_id !== uid ? <IconBtn n="dots-three-vertical" s={17} k="#6f7d9c" label="Mesaj seçenekleri" onPress={() => setSel(m)} /> : null}</View>} />
    <View style={{ gap: 8, paddingVertical: 8 }}>{yaziyor || text || kind !== 'mesaj' ? <Row gap={6}>{(['mesaj', 'selam', 'soru', 'konu'] as const).map((k) => <Pill key={k} title={k === 'mesaj' ? 'Mesaj' : KIND[k]} on={kind === k} onPress={() => setKind(k)} />)}</Row> : null}
      <Row gap={4}><Field style={{ flex: 1 }} placeholder="Sohbete katıl" value={text} onChangeText={setText} maxLength={500} onFocus={() => setYaziyor(true)} onBlur={() => setYaziyor(false)} onSubmitEditing={send} returnKeyType="send" /><IconBtn n="gift" label="Hediye gönder" onPress={() => member('Hediye göndermek için üye ol.', () => setHediye(true))} /><IconBtn n="paper-plane-right" label="Gönder" onPress={send} /></Row></View>
    <HediyeSheet open={hediye} onClose={() => setHediye(false)} kanal={ch.id} />
    <DuaForm open={dua} onClose={() => setDua(false)} />{ch.auto_category ? <IstekSheet ch={ch} open={song} onClose={() => setSong(false)} /> : <Sheet open={song} onClose={() => setSong(false)} title="İlahi iste"><YazIste ch={ch} done={() => setSong(false)} /></Sheet>}
    <Sheet open={!!sel} onClose={() => setSel(null)} title="Mesaj"><T>{sel?.author_name}: {sel?.body}</T>{sahip ? <><Btn kind="line" icon="trash" title="Mesajı sil" onPress={mod('delete', 'Mesaj silindi.')} /><Btn kind="line" icon="speaker-simple-slash" title="1 saat sustur" onPress={mod('mute', 'Bir saat susturuldu.', 60)} /><Btn kind="line" icon="speaker-simple-slash" title="1 hafta sustur" onPress={mod('mute', 'Bir hafta susturuldu.', 10080)} /></> : null}<Btn kind="line" icon="flag" title="Şikâyet et" onPress={() => member('Şikâyet göndermek için üye ol.', () => { const x = sel!; setSel(null); setRep({ type: 'radio_message', id: String(x.id) }); })} />
      <Btn kind="line" icon="prohibit" title="Bu kişiyi engelle" onPress={() => member('Birini engellemek için üye ol.', () => { const u = sel!.user_id; setSel(null); if (!u) return; setPref({ blocked: [...pref.blocked, u] }); void db.from('blocked_users').insert({ blocker_id: uid!, blocked_id: u }).then(() => toast('Bu kişinin mesajlarını artık görmeyeceksin.')); })} /></Sheet>
    <ReportSheet target={rep} onClose={() => setRep(null)} />
  </Screen>;
}
export function RadyoScreen() {
  const r = useRadio(); const list = resmi(r.channels); const ch = r.channel && !r.channel.owner_id ? r.channel : enIyi(r.channels);
  if (!ch) return <Screen title="Radyo">{r.loaded ? <Empty icon="radio" title="Radyoya ulaşılamadı" sub="Bağlantını kontrol et." action={<Btn small title="Tekrar dene" onPress={refresh} />} /> : <Loading />}</Screen>;
  return <Dinle key={ch.id} ch={ch} baslik="Radyo" ust={<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }} style={{ marginHorizontal: -18 }}>{list.map((x) => <Pill key={x.id} title={x.name} on={x.id === ch.id} dot={onAir(x)} onPress={() => radio.select(x.id)} />)}</ScrollView>} />;
}
const GUN = ['', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
export type Program = { id: string; channel_id: string; title: string; host: string | null; description: string | null; days: number[]; start_time: string; end_time: string };
export const gunler = (d: number[]) => (d.length === 7 ? 'Her gün' : [...d].sort().map((x) => GUN[x]).join(', '));
export function AkisScreen() {
  const nav = useNav(); const r = useRadio();
  const p = useLoad(() => q<Program[]>(db.from('radio_programs').select('*').order('start_time')));
  const h = useLoad(() => q<{ id: string; channel_id: string; title: string; started_at: string; peak_listeners: number }[]>(db.from('radio_streams').select('id,channel_id,title,started_at,peak_listeners').eq('status', 'ended').order('started_at', { ascending: false }).limit(20)));
  const n = (id: string) => r.channels.find((x) => x.id === id)?.name ?? '';
  return <Screen title="Yayın akışı" back={nav.goBack} onRefresh={() => Promise.all([p.reload(), h.reload()])}>
    {p.data?.length ? p.data.map((x) => <Card key={x.id}><Between><T w={700} style={{ flex: 1 }}>{x.title}</T><T w={700} k={c.goldL}>{x.start_time.slice(0, 5)}-{x.end_time.slice(0, 5)}</T></Between><Mut>{[n(x.channel_id), x.host, gunler(x.days)].filter(Boolean).join(' · ')}</Mut></Card>) : <Empty icon="calendar-dots" title={p.error ?? 'Henüz program eklenmedi'} />}
    {h.data?.length ? <><H s={17}>Geçmiş yayınlar</H>{h.data.map((x) => <View key={x.id}><T w={600}>{x.title}</T><Mut>{n(x.channel_id)} · {new Date(x.started_at).toLocaleDateString('tr-TR')} · en çok {x.peak_listeners} dinleyici</Mut></View>)}</> : null}
  </Screen>;
}
