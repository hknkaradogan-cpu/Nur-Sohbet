import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
export { sor } from '../shared/sor';
import { rpc } from '../shared/api';
import { useAuth } from '../shared/auth';
import { canliRadyolar, enIyi, nowPlaying, onAir, radio, useRadio, type Channel, type Phase } from '../shared/radio';
import { Between, Btn, c, Card, Field, Icon, IconBtn, Live, Mut, Pill, Row, Sheet, T, Toggle, useToast, Wave } from '../shared/ui';
import { KURAN } from './kuranMetni';
import { kuran, OKUYAN, RADYO, useKuran } from './kuranCalar';
import { useNav } from './nav';

export const PHASE: Record<Phase, string> = { kapali: 'Dinlemek için dokun', baglaniyor: 'Bağlanıyor', caliyor: 'Çalıyor', ara: 'Yayına kısa bir ara verildi', yayin_yok: 'Şu an yayın yok, başlayınca kendiliğinden çalar', video: 'Video yayında' };
export const titleOf = (ch: Channel | null) => nowPlaying(ch)?.item.title ?? (ch?.stream?.mode === 'mic' ? ch.stream.calan : null) ?? ch?.stream?.title ?? ch?.fallback_title ?? null;
/** Canlı yayın açık ama yayıncı konuşmuyor, müzik de çalmıyor. Dinleyici uygulama bozuldu sanmasın. */
export const sessizMi = (ch: Channel | null) => ch?.stream?.mode === 'mic' && ch.stream.status === 'live' && !ch.stream.mik_acik && !ch.stream.calan;
export const fazYazi = (ch: Channel | null, p: Phase) => (p === 'caliyor' && sessizMi(ch) ? 'Yayın açık, yayıncı şu an konuşmuyor' : PHASE[p]);
/** Üyelik gerektiren işlem: misafirse kayıt ekranına götürür. */
export function useMember() { const { session } = useAuth(); const nav = useNav(); return (reason: string, fn: () => void) => { if (session) fn(); else nav.navigate('Giris', { reason }); }; }

/** Ana sayfadaki kart yalnızca yönetici kanallarını gösterir: çalan ya da yayında olan. Üye kanalları Sohbet bölümündedir. */
export const kartKanali = (r: { on: boolean; channel: Channel | null; channels: Channel[] }) => (r.on && !r.channel?.owner_id && onAir(r.channel) ? r.channel : enIyi(r.channels));
/** Ekibin yayında olduğu diğer radyolar. */
export function CanliRadyolar() {
  const r = useRadio(); const nav = useNav(); const kart = kartKanali(r); const l = canliRadyolar(r.channels).filter((x) => x.id !== kart?.id);
  return <>{l.map((x) => <Card key={x.id} gold onPress={() => { radio.select(x.id); nav.navigate('Radyo'); }}><Row gap={12}><PlayBtn size={44} id={x.id} /><View style={{ flex: 1 }}><T w={700} numberOfLines={1}>{x.name}</T><Mut numberOfLines={1}>{titleOf(x)}</Mut><Mut s={12}>{x.listeners} dinleyici</Mut></View><Live /></Row></Card>)}</>;
}
export function RadioCard() {
  const r = useRadio(); const nav = useNav(); const ch = kartKanali(r); const live = onAir(ch); const bu = r.on && r.current === ch?.id;
  return <Card gold onPress={() => { if (ch && !r.on) radio.select(ch.id); nav.navigate('Radyo'); }}><Between><View style={{ flex: 1 }}><T w={700} s={17}>{ch?.name ?? 'Radyo'}</T><Mut>{r.failed ? 'Bağlantı kurulamadı' : ch ? `${ch.listeners} dinleyici` : 'Yükleniyor'}</Mut></View>{live ? <Live /> : null}</Between>
    <Row style={{ marginTop: 8 }}><View style={{ flex: 1 }}><Wave on={bu && r.phase === 'caliyor' && !sessizMi(ch)} /></View><PlayBtn size={48} id={ch?.id} /></Row>
    <Mut style={{ marginTop: 6 }} numberOfLines={1}>{bu ? (r.phase === 'caliyor' && !sessizMi(ch) ? titleOf(ch) ?? 'Çalıyor' : fazYazi(ch, r.phase)) : live ? titleOf(ch) : 'Şu an yayın yok'}</Mut></Card>;
}
export function PlayBtn({ size = 66, id }: { size?: number; id?: string }) {
  const r = useRadio(); const on = r.on && (!id || r.current === id);
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }}><IconBtn n={on ? 'pause' : 'play'} s={size * 0.42} k={c.ink} label={on ? 'Radyoyu durdur' : 'Radyoyu çal'} onPress={() => (on ? radio.stop() : void radio.play(id))} /></View>;
}
/** Alttaki küçük oynatıcı. Büyük oynatıcının zaten göründüğü sekmede yer kaplamaz. */
export function MiniPlayer({ sekme }: { sekme: string }) {
  const r = useRadio(); const k = useKuran(); const nav = useNav();
  if (k.on) return sekme === "Kur'an" ? null : <Between style={{ backgroundColor: '#16274f', borderTopWidth: 1, borderColor: '#a9853f', paddingLeft: 14, height: 54 }}><Pressable accessibilityRole="button" accessibilityLabel="Kur'an Dinle ekranını aç" style={{ flex: 1 }} onPress={() => nav.navigate("Kur'an")}><T w={600} s={14} numberOfLines={1}>{k.canli ? RADYO.find((x) => x[0] === k.canli)?.[1] : `${KURAN[k.sure! - 1].n} Suresi`}</T><Mut s={12} numberOfLines={1}>{k.canli ? "Kur'an Dinle" : OKUYAN.find((x) => x[0] === k.okuyan)?.[1]}</Mut></Pressable><IconBtn n="pause" label="Kur'an tilavetini durdur" onPress={kuran.dur} /></Between>;
  const ch = r.channel; if (!r.on || (sekme === 'Radyo' && !ch?.owner_id)) return null;
  return <Between style={{ backgroundColor: '#16274f', borderTopWidth: 1, borderColor: '#a9853f', paddingLeft: 14, height: 54 }}><Pressable accessibilityRole="button" accessibilityLabel="Dinlediğin kanalı aç" style={{ flex: 1 }} onPress={() => (ch?.owner_id ? nav.navigate('Kanal', { id: ch.id }) : nav.navigate('Radyo'))}><T w={600} s={14} numberOfLines={1}>{titleOf(ch) ?? ch?.name}</T><Mut s={12} numberOfLines={1}>{r.phase === 'caliyor' ? ch?.name : PHASE[r.phase]}</Mut></Pressable><IconBtn n="stop" label="Radyoyu kapat" onPress={radio.stop} /></Between>;
}
const CAT = [['kendim', 'Kendim'], ['ailem', 'Ailem'], ['hasta', 'Hasta'], ['vefat', 'Vefat eden yakınım'], ['diger', 'Diğer']] as const;
export const catName = (k: string) => CAT.find((x) => x[0] === k)?.[1] ?? k;
export function DuaForm({ open, onClose, onSent }: { open: boolean; onClose: () => void; onSent?: () => void }) {
  const toast = useToast(); const [cat, setCat] = useState<string>('kendim'); const [body, setBody] = useState(''); const [anon, setAnon] = useState(false); const [priv, setPriv] = useState(true); const [air, setAir] = useState(false);
  const send = async () => { if (body.trim().length < 5) return toast('Dua isteğini biraz daha açık yaz.', true); await rpc('dua_submit', { p_body: body, p_category: cat, p_anonymous: anon, p_admins_only: priv, p_on_air: air }); setBody(''); onClose(); onSent?.(); toast('Dua isteğin yayın ekibine ulaştı. Allah kabul etsin.'); };
  return <Sheet open={open} onClose={onClose} title="Dua iste"><Mut>Kimin için?</Mut><Row style={{ flexWrap: 'wrap' }} gap={8}>{CAT.map(([k, n]) => <Pill key={k} title={n} on={cat === k} onPress={() => setCat(k)} />)}</Row>
    <Field multiline placeholder="Duanı ve niyetini buraya yaz" value={body} onChangeText={setBody} maxLength={1000} />
    <Toggle title="İsmimi gizle" sub="Yayın ekibi de adını görmez." value={anon} onChange={setAnon} />
    <Toggle title="Yalnızca yayın ekibi görsün" sub="Kapatırsan, onaydan sonra Dua Duvarı'nda herkes görür." value={priv} onChange={setPriv} />
    <Toggle title="Yayında okunabilir" sub="İzin vermezsen yayında okunmaz." value={air} onChange={setAir} />
    <Btn title="Dua isteğini gönder" icon="paper-plane-right" onPress={send} /><Mut>Telefon, adres gibi kişisel bilgiler yazma.</Mut></Sheet>;
}
const NEDEN = ['Hakaret veya nefret', 'Uygunsuz içerik', 'Spam veya reklam', 'Kişisel bilgi', 'Yanlış dini bilgi'];
export function ReportSheet({ target, onClose }: { target: { type: string; id: string } | null; onClose: () => void }) {
  const toast = useToast();
  return <Sheet open={!!target} onClose={onClose} title="Şikâyet et">{NEDEN.map((n) => <Btn key={n} kind="line" title={n} onPress={async () => { await rpc('report_create', { p_type: target!.type, p_target: target!.id, p_reason: n }); onClose(); toast('Şikâyetin iletildi. İnceleyeceğiz.'); }} />)}</Sheet>;
}
export const Note = ({ children }: { children: string }) => <Row style={{ alignItems: 'flex-start' }}><Icon n="info" s={17} k={c.mut} /><Mut style={{ flex: 1 }}>{children}</Mut></Row>;
