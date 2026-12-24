import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { db, hata, rpc } from '../shared/api';
import { useAuth } from '../shared/auth';
import { Avatar } from '../shared/avatar';
import { resmi, useRadio } from '../shared/radio';
import { sor } from '../shared/sor';
import { useLoad } from '../shared/useLoad';
import { ago, Between, Btn, c, Card, Empty, Field, H, Loading, Mut, Pill, Row, Screen, Sheet, T, useToast } from '../shared/ui';
import { Zil } from './Bildirimler';
import { ROL, useMe } from './ctx';

type U = { id: string; display_name: string; avatar_url: string | null; created_at: string; email: string; last_sign_in_at: string | null; confirmed: boolean; role: string | null; applied: boolean; banned: boolean; channel_name: string | null };
type Uye = U & { username: string | null; application: string | null; channels: string[]; kanal: { id: string; name: string; is_active: boolean; live: boolean } | null; mesaj_sayisi: number; mesajlar: { id: number; body: string; created_at: string; kanal: string }[] };
const once = (d: string) => { const x = ago(d); return x === 'şimdi' ? 'az önce' : /\d{4}$/.test(x) ? x : `${x} önce`; };
const FILTRE = [['hepsi', 'Tüm üyeler'], ['yeni', 'Bu hafta katılan'], ['ekip', 'Ekip ve başvurular'], ['engelli', 'Engelli']] as const;

export function UyelerScreen() {
  const [s, setS] = useState(''); const [f, setF] = useState<string>('hepsi'); const [ac, setAc] = useState<string | null>(null); const [ek, setEk] = useState<U[]>([]); const toast = useToast();
  const l = useLoad(async () => { const r = await rpc<{ total: number; rows: U[] }>('staff_uyeler', { p_search: s.trim(), p_filter: f }); setEk([]); return r; }, [s, f]); const { reload } = l;
  useEffect(() => { const t = setInterval(() => { if (!ek.length) void reload(); }, 30000); return () => clearInterval(t); }, [reload, ek.length]);
  if (ac) return <UyeDetay id={ac} back={() => { setAc(null); void l.reload(); }} />;
  const rows = [...(l.data?.rows ?? []), ...ek]; const total = l.data?.total ?? 0;
  const daha = async () => { const r = await rpc<{ rows: U[] }>('staff_uyeler', { p_search: s.trim(), p_filter: f, p_offset: rows.length }).catch((e) => { toast(hata(e), true); return { rows: [] as U[] }; }); setEk((o) => [...o, ...r.rows.filter((x) => !rows.some((y) => y.id === x.id))]); };
  return <Screen title="Üyeler" onRefresh={l.reload} right={<Row gap={0}>{l.data ? <T w={700} k={c.goldL}>{total.toLocaleString('tr-TR')} kişi</T> : null}<Zil /></Row>}>
    <Field icon="magnifying-glass" placeholder="Ad, e-posta ya da kanal ara" value={s} onChangeText={setS} autoCapitalize="none" /><Row style={{ flexWrap: 'wrap' }} gap={8}>{FILTRE.map(([k, t]) => <Pill key={k} title={t} on={f === k} onPress={() => { l.setData(null); setF(k); }} />)}</Row>
    {l.loading ? <Loading /> : l.error ? <Empty icon="warning-circle" title={l.error} action={<Btn small title="Tekrar dene" onPress={l.reload} />} /> : !rows.length ? <Empty icon="users-three" title="Üye bulunamadı" /> : rows.map((x) => <Card key={x.id} gold={x.applied} onPress={() => setAc(x.id)}><Row gap={12}><Avatar url={x.avatar_url} name={x.display_name} /><View style={{ flex: 1 }}><T w={700} numberOfLines={1}>{x.display_name}</T><Mut numberOfLines={1}>{x.email}</Mut><Mut s={12} numberOfLines={1}>{x.applied ? 'Ekip başvurusu bekliyor' : x.channel_name ? `Kanalı: ${x.channel_name}` : `${once(x.created_at)} katıldı`}</Mut></View><T s={13} k={x.banned ? c.red : x.confirmed ? c.goldL : c.mut}>{x.banned ? 'Engelli' : x.role ? ROL[x.role].split(' (')[0] : x.confirmed ? '' : 'Doğrulanmadı'}</T></Row></Card>)}
    {rows.length && rows.length < total ? <Btn kind="line" title="Daha fazla göster" onPress={daha} /> : null}</Screen>;
}

export function UyeDetay({ id, back }: { id: string; back: () => void }) {
  const l = useLoad(() => rpc<Uye | null>('staff_uye', { p_user: id }), [id]); const { me } = useMe(); const a = useAuth(); const toast = useToast(); const [yetki, setYetki] = useState(false); const u = l.data;
  if (!u) return <Screen title="Üye" back={back}>{l.loading ? <Loading /> : <Empty icon="user" title={l.error ?? 'Bu hesap artık yok'} />}</Screen>;
  const rank = me?.rank ?? 0; const ben = u.id === a.session?.user.id; const kilitli = ben || u.role === 'superadmin' || (u.role === 'admin' && rank < 4);
  const yap = (f: () => Promise<unknown>, m: string) => { void f().then(() => { toast(m); return l.reload(); }).catch((e) => toast(hata(e), true)); };
  const sil = async () => {
    const yol = await rpc<string[]>('staff_hesap_sil', { p_user: u.id });
    // Hesap silindi; geride kalan ses dosyaları ve profil resmi de depodan temizlenir.
    try { for (let i = 0; i < yol.length; i += 100) await db.storage.from('radio-library').remove(yol.slice(i, i + 100)); const { data } = await db.storage.from('avatars').list(u.id, { limit: 100 }); if (data?.length) await db.storage.from('avatars').remove(data.map((x) => `${u.id}/${x.name}`)); const g = await db.storage.from('yayin-gorsel').list(u.id, { limit: 100 }); if (g.data?.length) await db.storage.from('yayin-gorsel').remove(g.data.map((x) => `${u.id}/${x.name}`)); } catch { /* dosya temizliği hesabın silinmesini etkilemez */ }
    toast('Hesap silindi.'); back();
  };
  const Bilgi = ({ t, v }: { t: string; v: string }) => <Between><Mut>{t}</Mut><T s={14} w={600} style={{ flexShrink: 1, textAlign: 'right' }}>{v}</T></Between>;
  return <Screen title="Üye" back={back} onRefresh={l.reload}>
    <Card gold style={{ gap: 9 }}><Row gap={13}><Avatar url={u.avatar_url} name={u.display_name} s={58} /><View style={{ flex: 1 }}><T w={700} s={18}>{u.display_name}</T><Mut selectable>{u.email}</Mut>{u.banned ? <T w={700} k={c.red} s={14}>Engelli</T> : null}</View></Row>
      <Bilgi t="Katıldı" v={new Date(u.created_at).toLocaleString('tr-TR')} /><Bilgi t="Son giriş" v={u.last_sign_in_at ? once(u.last_sign_in_at) : 'Hiç girmedi'} /><Bilgi t="E-posta" v={u.confirmed ? 'Doğrulandı' : 'Doğrulanmadı'} /><Bilgi t="Yetki" v={u.role ? ROL[u.role] : 'Üye'} />{u.kanal ? <Bilgi t="Sohbet kanalı" v={`${u.kanal.name}${u.kanal.live ? ', yayında' : u.kanal.is_active ? '' : ', durduruldu'}`} /> : null}</Card>
    {u.applied ? <Card gold><T w={700} k={c.goldL}>Ekip başvurusu</T><T>{u.application || 'Not yazmamış'}</T></Card> : null}
    {kilitli ? <Mut>{ben ? 'Bu senin hesabın. Kendini engelleyemez ya da buradan silemezsin.' : 'Bu hesaba işlem yapma yetkin yok.'}</Mut> : <View style={{ gap: 10 }}>
      <Btn kind="line" icon="shield-check" title="Yetki ver ya da değiştir" onPress={() => setYetki(true)} />
      <Btn kind={u.banned ? 'line' : 'red'} icon="prohibit" title={u.banned ? 'Engeli kaldır' : 'Üyeyi engelle'} onPress={() => sor(u.banned ? 'Engel kaldırılsın mı?' : 'Üye engellensin mi?', u.banned ? 'Yeniden yazabilir ve yayın yapabilir.' : 'Mesaj yazamaz, dua gönderemez, yayın yapamaz. Kanalı ve yayını hemen kapanır.', u.banned ? 'Kaldır' : 'Engelle', () => yap(() => rpc('staff_ban', { p_user: u.id, p_ban: !u.banned }), u.banned ? 'Engel kaldırıldı.' : 'Üye engellendi.'))} />
      <Btn kind="red" icon="trash" title="Hesabı sil" onPress={() => sor('Hesap silinsin mi?', `${u.display_name} adlı üyenin hesabı, kanalı, mesajları, duaları ve yüklediği dosyalar silinir. Geri alınamaz. Aynı e-postayla yeniden üye olabilir, uzak tutmak istiyorsan engelle.`, 'Sil', () => { void sil().catch((e) => toast(hata(e), true)); })} /></View>}
    <Between><H s={17}>Mesajları</H><Mut>{u.mesaj_sayisi} mesaj</Mut></Between>
    {u.mesajlar.length ? <>{u.mesajlar.map((m) => <View key={m.id} style={{ borderBottomWidth: 1, borderColor: '#1f2e55', paddingBottom: 8 }}><T>{m.body}</T><Mut s={12}>{m.kanal} · {once(m.created_at)}</Mut></View>)}{kilitli ? null : <Btn small kind="line" icon="trash" title="Bütün mesajlarını sil" onPress={() => sor('Bütün mesajları silinsin mi?', `${u.mesaj_sayisi} mesaj sohbetlerden kaldırılır.`, 'Sil', () => yap(() => rpc('staff_mesajlari_sil', { p_user: u.id }), 'Mesajları silindi.'))} />}</> : <Mut>Sohbete hiç mesaj yazmamış.</Mut>}
    <YetkiSheet u={u} open={yetki} onClose={() => setYetki(false)} done={l.reload} /></Screen>;
}
function YetkiSheet({ u, open, onClose, done }: { u: Uye; open: boolean; onClose: () => void; done: () => Promise<unknown> }) {
  const { me } = useMe(); const r = useRadio(); const toast = useToast(); const [role, setRole] = useState(u.role); const [ch, setCh] = useState(u.channels); useEffect(() => { if (open) { setRole(u.role); setCh(u.channels); } }, [open, u]);
  const sec: [string | null, string][] = [[null, 'Yetkisiz üye'], ['moderator', ROL.moderator], ['operator', ROL.operator]]; if ((me?.rank ?? 0) >= 4) sec.push(['admin', ROL.admin]);
  return <Sheet open={open} onClose={onClose} title="Yetki">{sec.map(([k, t]) => <Btn key={t} small kind={role === k ? 'gold' : 'line'} title={t} onPress={() => setRole(k)} />)}
    {role === 'moderator' || role === 'operator' ? <><T w={600}>Hangi kanallarda</T><Row style={{ flexWrap: 'wrap' }} gap={7}>{resmi(r.channels).map((x) => <Pill key={x.id} title={x.name} on={ch.includes(x.id)} onPress={() => setCh(ch.includes(x.id) ? ch.filter((y) => y !== x.id) : [...ch, x.id])} />)}</Row></> : null}
    <Btn title="Yetkiyi kaydet" onPress={async () => { await rpc('staff_set_role', { p_user: u.id, p_role: role, p_channels: ch }); await done(); onClose(); toast('Yetki güncellendi.'); }} /></Sheet>;
}
