import React, { useState } from 'react';
import { FlatList, Image, ScrollView, View } from 'react-native';
import { db, hata, q, rpc } from '../shared/api';
import { useAuth } from '../shared/auth';
import { KIND, useChat, type Msg } from '../shared/chat';
import { nowPlaying, onAir, radio, useRadio } from '../shared/radio';
import { useLoad, useTick } from '../shared/useLoad';
import { Between, Btn, c, Card, Empty, Field, H, Icon, IconBtn, Live, mmss, Mut, Pill, Row, Screen, Sheet, T, useToast, Wave } from '../shared/ui';
import { YouTube } from '../shared/YouTube';
import { useNav } from './nav';
import { DuaForm, PHASE, PlayBtn, ReportSheet, titleOf, useMember } from './parts';
import { setPref, usePrefs } from './store';

export function RadyoScreen() {
  const r = useRadio(); const ch = r.channel; const chat = useChat(r.current); const auth = useAuth(); const member = useMember(); const toast = useToast(); const nav = useNav(); const pref = usePrefs();
  const [text, setText] = useState(''); const [kind, setKind] = useState('mesaj'); const [dua, setDua] = useState(false); const [song, setSong] = useState(false); const [songText, setSongText] = useState('');
  const [sel, setSel] = useState<Msg | null>(null); const [rep, setRep] = useState<{ type: string; id: string } | null>(null);
  const np = nowPlaying(ch); useTick(1000, r.phase === 'caliyor' && !!np);
  const msgs = chat.msgs.filter((m) => !m.user_id || !pref.blocked.includes(m.user_id));
  const send = () => member('Yayın sohbetine yazmak için üye ol.', () => { const b = text; if (!b.trim() || !ch) return; setText(''); rpc('radio_send', { p_channel: ch.id, p_body: b, p_kind: kind }).then(() => setKind('mesaj')).catch((e) => { setText(b); toast(hata(e), true); }); });
  const head = <View style={{ gap: 13, paddingBottom: 10 }}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }} style={{ marginHorizontal: -18 }}>{r.channels.map((x) => <Pill key={x.id} title={x.name} on={x.id === r.current} dot={onAir(x)} onPress={() => radio.select(x.id)} />)}</ScrollView>
    {ch?.stream?.mode === 'youtube' && ch.stream.youtube_id && ch.stream.status === 'live' ? <YouTube id={ch.stream.youtube_id} at={ch.stream.youtube_at} /> :
      <View style={{ height: 190, alignItems: 'center', justifyContent: 'center' }}><View style={{ position: 'absolute', left: -18, right: -18 }}><Wave on={r.phase === 'caliyor'} n={44} /></View>
        <View style={{ width: 176, height: 176, borderRadius: 88, borderWidth: 4, borderColor: c.gold, backgroundColor: '#122450', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}><Image source={ch?.logo_url ? { uri: ch.logo_url } : require('../../assets/mark.png')} style={ch?.logo_url ? { width: 176, height: 176 } : { width: 112, height: 112 }} /></View></View>}
    <View style={{ alignItems: 'center', gap: 3 }}><Row>{onAir(ch) ? <Live /> : null}<T w={700} s={18} style={{ textAlign: 'center', flexShrink: 1 }}>{titleOf(ch) ?? ch?.name ?? 'Radyo'}</T></Row>
      <Mut>{[np?.item.artist ?? ch?.stream?.host, ch ? `${ch.listeners} dinleyici` : null].filter(Boolean).join(' · ')}</Mut>
      <Mut>{r.failed ? 'Sunucuya ulaşılamadı. Tekrar deneniyor.' : r.phase === 'caliyor' && np ? `${mmss(np.offsetMs)} / ${mmss(np.item.ms)}` : r.on ? PHASE[r.phase] : onAir(ch) ? PHASE.kapali : 'Şu an yayın yok'}</Mut></View>
    <Row style={{ justifyContent: 'center' }} gap={26}><IconBtn n="skip-back" s={27} label="Önceki kanal" onPress={() => radio.step(-1)} /><PlayBtn /><IconBtn n="skip-forward" s={27} label="Sonraki kanal" onPress={() => radio.step(1)} /></Row>
    <Row gap={8}><Btn small kind="line" icon="music-notes" title="İlahi iste" style={{ flex: 1 }} onPress={() => member('İlahi istemek için üye ol.', () => setSong(true))} /><Btn small kind="line" icon="hands-praying" title="Dua iste" style={{ flex: 1 }} onPress={() => member('Dua isteği göndermek için üye ol.', () => setDua(true))} /></Row>
    <Between><T w={700} k={c.goldL}>Yayın sohbeti</T><Row gap={0}><IconBtn n={r.volume > 0 ? 'speaker-simple-high' : 'speaker-simple-slash'} label={r.volume > 0 ? 'Sesi kapat' : 'Sesi aç'} s={20} onPress={() => radio.volume(r.volume > 0 ? 0 : 1)} /><IconBtn n="calendar-dots" label="Yayın akışı" s={20} onPress={() => nav.navigate('Akis')} /></Row></Between>
  </View>;
  return <Screen title="Radyo" scroll={false}>
    <FlatList data={msgs} keyExtractor={(m) => String(m.id)} ListHeaderComponent={head} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 10 }}
      ListEmptyComponent={<Empty icon="chats-circle" title={chat.error ? 'Sohbet yüklenemedi' : 'Henüz mesaj yok'} sub={chat.error ? 'Bağlantını kontrol et.' : 'İlk selamı sen ver.'} />}
      renderItem={({ item: m }) => <View style={{ flexDirection: 'row', gap: 6, paddingVertical: 5 }}><T style={{ flex: 1 }} onLongPress={() => m.user_id !== auth.session?.user.id && setSel(m)}><T w={700} k={c.goldL}>{m.author_name} </T>{KIND[m.kind] ? <T k="#8fd0e0" s={13}>{KIND[m.kind]}: </T> : null}{m.body}</T>{m.on_air ? <Icon n="broadcast" k={c.gold} s={18} /> : null}
        {m.user_id !== auth.session?.user.id ? <IconBtn n="dots-three-vertical" s={17} k="#6f7d9c" label="Mesaj seçenekleri" onPress={() => setSel(m)} /> : null}</View>} />
    <View style={{ gap: 8, paddingVertical: 8 }}><Row gap={6}>{(['mesaj', 'selam', 'soru', 'konu'] as const).map((k) => <Pill key={k} title={k === 'mesaj' ? 'Mesaj' : KIND[k]} on={kind === k} onPress={() => setKind(k)} />)}</Row>
      <Row gap={4}><Field style={{ flex: 1 }} placeholder="Sohbete katıl" value={text} onChangeText={setText} maxLength={500} onSubmitEditing={send} returnKeyType="send" /><IconBtn n="paper-plane-right" label="Gönder" onPress={send} /></Row></View>
    <DuaForm open={dua} onClose={() => setDua(false)} />
    <Sheet open={song} onClose={() => setSong(false)} title="İlahi iste"><Field placeholder="İlahi ya da sure adı" value={songText} onChangeText={setSongText} maxLength={200} /><Btn title="İsteği gönder" onPress={async () => { if (songText.trim().length < 2 || !ch) return; await rpc('song_request', { p_channel: ch.id, p_body: songText }); setSongText(''); setSong(false); toast('İsteğin yayın masasına ulaştı.'); }} /></Sheet>
    <Sheet open={!!sel} onClose={() => setSel(null)} title="Mesaj"><T>{sel?.author_name}: {sel?.body}</T><Btn kind="line" icon="flag" title="Şikâyet et" onPress={() => member('Şikâyet göndermek için üye ol.', () => { const s = sel!; setSel(null); setRep({ type: 'radio_message', id: String(s.id) }); })} />
      <Btn kind="line" icon="prohibit" title="Bu kişiyi engelle" onPress={() => member('Birini engellemek için üye ol.', () => { const u = sel!.user_id; setSel(null); if (!u) return; setPref({ blocked: [...pref.blocked, u] }); void db.from('blocked_users').insert({ blocker_id: auth.session!.user.id, blocked_id: u }).then(() => toast('Bu kişinin mesajlarını artık görmeyeceksin.')); })} /></Sheet>
    <ReportSheet target={rep} onClose={() => setRep(null)} />
  </Screen>;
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
