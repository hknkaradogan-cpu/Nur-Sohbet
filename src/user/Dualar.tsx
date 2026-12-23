import type { RouteProp } from '@react-navigation/native';
import { useRoute } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { db, hata, q, rpc } from '../shared/api';
import { useAuth } from '../shared/auth';
import { useLoad } from '../shared/useLoad';
import { ago, Between, Btn, c, Card, Empty, Field, Icon, IconBtn, Loading, Mut, Row, Screen, T, Toggle, useToast } from '../shared/ui';
import { useNav, type Routes } from './nav';
import { catName, DuaForm, Note, ReportSheet, sor, useMember } from './parts';
type Post = { id: string; author_name: string; category: string; body: string; amin_count: number; comment_count: number; created_at: string };
export function useAmen(uid?: string) {
  const mine = useLoad(async () => (uid ? (await q<{ post_id: string }[]>(db.from('dua_amens').select('post_id'))).map((x) => x.post_id) : []), [uid]);
  return { has: (id: string) => mine.data?.includes(id) ?? false, async toggle(id: string) { const r = await rpc<{ mine: boolean; count: number }>('dua_amen', { p_post: id }); mine.setData((o) => (r.mine ? [...(o ?? []), id] : (o ?? []).filter((x) => x !== id))); return r.count; } };
}
export function DualarScreen() {
  const nav = useNav(); const { session } = useAuth(); const member = useMember(); const toast = useToast(); const [form, setForm] = useState(false); const [rep, setRep] = useState<{ type: string; id: string } | null>(null);
  const p = useLoad(() => q<Post[]>(db.from('dua_wall_posts').select('id,author_name,category,body,amin_count,comment_count,created_at').order('created_at', { ascending: false }).limit(60))); const am = useAmen(session?.user.id);
  const { reload } = p; useEffect(() => { const ch = db.channel('duvar').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'dua_wall_posts' }, () => void reload()).subscribe(); return () => { void db.removeChannel(ch); }; }, [reload]);
  const amen = (x: Post) => member('Amin demek için üye ol.', () => { am.toggle(x.id).then((n) => p.setData((o) => (o ?? []).map((y) => (y.id === x.id ? { ...y, amin_count: n } : y)))).catch((e) => toast(hata(e), true)); });
  return <Screen title="Dua Duvarı" back={nav.goBack} onRefresh={p.reload} right={session ? <Btn small kind="text" title="Dualarım" onPress={() => nav.navigate('Dualarim')} /> : undefined}>
    <Btn icon="hands-praying" title="Dua iste" onPress={() => member('Dua isteği göndermek için üye ol.', () => setForm(true))} />
    {p.loading ? <Loading /> : !p.data?.length ? <Empty icon="hands-praying" title={p.error ?? 'Duvarda henüz dua yok'} sub={p.error ? 'Aşağı çekerek yenile.' : 'Paylaşılan dualar onaydan sonra burada görünür.'} /> : p.data.map((x) => <Card key={x.id} onPress={() => nav.navigate('Dua', { id: x.id })}>
      <Between><T w={700}>{x.author_name}</T><Mut>{catName(x.category)} · {ago(x.created_at)}</Mut></Between><T style={{ marginVertical: 8 }}>{x.body}</T>
      <Row gap={8}><Btn small kind={am.has(x.id) ? 'gold' : 'line'} icon="hands-praying" title={`${x.amin_count} amin`} onPress={() => amen(x)} /><Row gap={5} style={{ flex: 1 }}><Icon n="chats-circle" s={17} k={c.mut} /><Mut>{x.comment_count}</Mut></Row><IconBtn n="flag" s={17} k="#6f7d9c" label="Şikâyet et" onPress={() => member('Şikâyet göndermek için üye ol.', () => setRep({ type: 'dua_post', id: x.id }))} /></Row></Card>)}
    <DuaForm open={form} onClose={() => setForm(false)} /><ReportSheet target={rep} onClose={() => setRep(null)} />
  </Screen>;
}
type Com = { id: number; user_id: string; author_name: string; body: string; created_at: string };
export function DuaScreen() {
  const nav = useNav(); const { id } = useRoute<RouteProp<Routes, 'Dua'>>().params; const { session } = useAuth(); const member = useMember(); const toast = useToast(); const [t, setT] = useState(''); const [rep, setRep] = useState<{ type: string; id: string } | null>(null); const am = useAmen(session?.user.id);
  const p = useLoad(() => q<Post | null>(db.from('dua_wall_posts').select('id,author_name,category,body,amin_count,comment_count,created_at').eq('id', id).maybeSingle())); const cs = useLoad(() => q<Com[]>(db.from('dua_comments').select('*').eq('post_id', id).order('id').limit(200)));
  const send = () => member('Destek mesajı yazmak için üye ol.', () => { const b = t; if (b.trim().length < 2) return; setT(''); rpc('dua_comment', { p_post: id, p_body: b }).then(cs.reload).catch((e) => { setT(b); toast(hata(e), true); }); });
  return <Screen title="Dua" back={nav.goBack} onRefresh={() => Promise.all([p.reload(), cs.reload()])} footer={<Row gap={4} style={{ padding: 12 }}><Field style={{ flex: 1 }} placeholder="Destek mesajı yaz" value={t} onChangeText={setT} maxLength={300} onSubmitEditing={send} /><IconBtn n="paper-plane-right" label="Gönder" onPress={send} /></Row>}>
    {p.data ? <Card gold><Between><T w={700}>{p.data.author_name}</T><Mut>{catName(p.data.category)}</Mut></Between><T s={16} style={{ marginVertical: 10 }}>{p.data.body}</T><Btn small kind={am.has(id) ? 'gold' : 'line'} icon="hands-praying" title={`${p.data.amin_count} amin`} onPress={() => member('Amin demek için üye ol.', () => { am.toggle(id).then((n) => p.setData((o) => o && { ...o, amin_count: n })).catch((e) => toast(hata(e), true)); })} /></Card> : p.loading ? <Loading /> : <Empty icon="info" title={p.error ?? 'Bu dua artık yayında değil'} />}
    {cs.data?.map((x) => <Between key={x.id}><View style={{ flex: 1 }}><T><T w={700} k={c.goldL}>{x.author_name} </T>{x.body}</T><Mut s={12}>{ago(x.created_at)}</Mut></View>{x.user_id === session?.user.id ? <IconBtn n="trash" s={17} k="#6f7d9c" label="Mesajımı sil" onPress={() => { rpc('dua_comment_delete', { p_id: x.id }).then(cs.reload).catch((e) => toast(hata(e), true)); }} /> : <IconBtn n="flag" s={16} k="#6f7d9c" label="Şikâyet et" onPress={() => member('Şikâyet göndermek için üye ol.', () => setRep({ type: 'dua_comment', id: String(x.id) }))} />}</Between>)}
    <ReportSheet target={rep} onClose={() => setRep(null)} /></Screen>;
}
type Mine = { id: string; category: string; body: string; is_anonymous: boolean; admins_only: boolean; allow_on_air: boolean; status: string; read_at: string | null; created_at: string };
const DURUM: Record<string, string> = { new: 'Bekliyor', read: 'Yayında okundu', archived: 'Görüldü', rejected: 'Yayımlanmadı' };
export function DualarimScreen() {
  const nav = useNav(); const toast = useToast(); const l = useLoad(() => q<Mine[]>(db.from('dua_requests').select('id,category,body,is_anonymous,admins_only,allow_on_air,status,read_at,created_at').order('created_at', { ascending: false })));
  const izin = async (x: Mine, a: boolean, b: boolean) => { try { await rpc('dua_consent', { p_id: x.id, p_admins_only: a, p_on_air: b }); await l.reload(); } catch (e) { toast(hata(e), true); } };
  return <Screen title="Dualarım" back={nav.goBack} onRefresh={l.reload}><Note>İzinlerini istediğin an değiştirebilir, dua isteğini tamamen silebilirsin.</Note>
    {l.loading ? <Loading /> : !l.data?.length ? <Empty icon="hands-praying" title={l.error ?? 'Henüz dua isteğin yok'} /> : l.data.map((x) => <Card key={x.id} gold={x.status === 'read'}><Between><T w={700}>{catName(x.category)}{x.is_anonymous ? ', isim gizli' : ''}</T><T s={13} k={x.status === 'read' ? c.green : c.mut}>{DURUM[x.status]}</T></Between><T style={{ marginVertical: 8 }}>{x.body}</T>
      <Toggle title="Yalnızca yayın ekibi görsün" value={x.admins_only} onChange={(v) => void izin(x, v, x.allow_on_air)} /><Toggle title="Yayında okunabilir" value={x.allow_on_air} onChange={(v) => void izin(x, x.admins_only, v)} />
      <Btn small kind="text" icon="trash" title="Dua isteğini sil" onPress={() => sor('Dua isteğin silinsin mi?', 'Bu işlem geri alınamaz.', 'Sil', () => { void q(db.from('dua_requests').delete().eq('id', x.id)).then(l.reload).catch((e) => toast(hata(e), true)); })} /></Card>)}</Screen>;
}
