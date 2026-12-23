import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { db, hata, rpc } from '../shared/api';
import { Avatar } from '../shared/avatar';
import { radio, refresh, useRadio } from '../shared/radio';
import { sor } from '../shared/sor';
import { useLoad } from '../shared/useLoad';
import { ago, Between, Btn, c, Card, Empty, Field, Live, Loading, Mut, Pill, Row, Screen, T, useToast } from '../shared/ui';
import { useMe } from './ctx';
import { KanalForm } from './KanalForm';
import { Mesajlar } from './Moderasyon';
import { UyeDetay } from './Uyeler';
import { setKanal } from './Yayin';

export type KL = { id: string; slug: string; name: string; code: string | null; description: string | null; logo_url: string | null; is_active: boolean; owner_id: string | null; owner_name: string | null; listeners: number; stream_id: string | null; title: string | null; mode: string | null; status: string | null; is_auto: boolean | null; started_at: string | null; yedek: boolean; mesaj: number };
export const canli = (k: KL) => !!k.stream_id && !k.is_auto;
const durum = (k: KL) => !k.is_active ? (k.owner_id ? 'Durduruldu' : 'Gizli') : canli(k) ? (k.status === 'paused' ? 'Ara verildi' : k.mode === 'mic' ? 'Mikrofonla yayında' : k.mode === 'youtube' ? 'YouTube yayında' : 'Yayında') : k.stream_id || k.yedek ? 'Kendi kendine çalıyor' : 'Kapalı';
/** Bütün kanallar; yayın başlayıp bitince kendiliğinden yenilenir. */
export function useKanalListesi(on = true) {
  const l = useLoad(async () => (on ? await rpc<KL[]>('staff_kanal_listesi') : []), [on]); const { reload } = l;
  useEffect(() => { if (!on) return; const t = setInterval(() => void reload(), 15000); const x = db.channel('kanal-liste-' + Math.random()).on('postgres_changes', { event: '*', schema: 'public', table: 'radio_streams' }, () => void reload()).subscribe(); return () => { clearInterval(t); void db.removeChannel(x); }; }, [on, reload]);
  return l;
}
const F = [['hepsi', 'Hepsi'], ['canli', 'Şu an yayında'], ['uye', 'Üye kanalları'], ['radyo', 'Yönetici kanalları'], ['dur', 'Durdurulan']] as const;
export function KanallarScreen() {
  const l = useKanalListesi(); const [f, setF] = useState<string>('hepsi'); const [s, setS] = useState(''); const [ac, setAc] = useState<string | null>(null); const [yeni, setYeni] = useState(false); const secili = l.data?.find((x) => x.id === ac);
  if (ac && secili) return <KanalDetay k={secili} back={() => setAc(null)} yenile={l.reload} />;
  const ara = s.trim().toLocaleLowerCase('tr'); const list = (l.data ?? []).filter((k) => (f === 'canli' ? canli(k) : f === 'uye' ? !!k.owner_id : f === 'radyo' ? !k.owner_id : f === 'dur' ? !k.is_active : true) && (!ara || `${k.name} ${k.owner_name ?? ''} ${k.code ?? ''}`.toLocaleLowerCase('tr').includes(ara)));
  return <Screen title="Kanallar" onRefresh={l.reload} right={l.data ? <T w={700} k={c.goldL} style={{ paddingRight: 18 }}>{l.data.filter(canli).length} yayında</T> : undefined}>
    <Btn icon="plus" title="Kendi kanalını aç" onPress={() => setYeni(true)} />
    <Field icon="magnifying-glass" placeholder="Kanal, sahip ya da kod ara" value={s} onChangeText={setS} /><Row style={{ flexWrap: 'wrap' }} gap={8}>{F.map(([k, t]) => <Pill key={k} title={t} on={f === k} onPress={() => setF(k)} />)}</Row>
    {l.loading ? <Loading /> : l.error && !l.data ? <Empty icon="warning-circle" title={l.error} action={<Btn small title="Tekrar dene" onPress={l.reload} />} /> : !list.length ? <Empty icon="chats-circle" title={f === 'canli' ? 'Şu an yayında kanal yok' : 'Kanal bulunamadı'} /> : list.map((k) => <Card key={k.id} gold={canli(k)} onPress={() => setAc(k.id)}><Row gap={12}><Avatar url={k.logo_url} name={k.name} s={48} /><View style={{ flex: 1 }}><T w={700} numberOfLines={1}>{k.name}</T><Mut numberOfLines={1}>{k.owner_name ? `Sahibi ${k.owner_name}` : 'Yönetici kanalı, ana sayfada'}</Mut><Mut s={12} numberOfLines={1}>{k.listeners} dinleyici · bugün {k.mesaj} mesaj</Mut></View><View style={{ alignItems: 'flex-end', gap: 4 }}>{canli(k) ? <Live /> : null}<T s={12} k={k.is_active ? c.mut : c.red}>{durum(k)}</T></View></Row></Card>)}
    <KanalForm id={null} open={yeni} onClose={() => setYeni(false)} done={async (id) => { await l.reload(); setF('hepsi'); setS(''); setAc(id); }} /></Screen>;
}
function KanalDetay({ k, back, yenile }: { k: KL; back: () => void; yenile: () => Promise<unknown> }) {
  const r = useRadio(); const toast = useToast(); const nav = useNavigation<{ navigate: (n: string) => void }>(); const [uye, setUye] = useState<string | null>(null); const [duz, setDuz] = useState(false); const { me } = useMe(); const dinliyor = r.on && r.current === k.id;
  useEffect(() => () => { if (radio.on()) radio.stop(); }, []);
  if (uye) return <UyeDetay id={uye} back={() => { setUye(null); void yenile(); }} />;
  const yap = (f: () => Promise<unknown>, m: string, cik?: boolean) => { void f().then(async () => { toast(m); if (cik) back(); await yenile(); await refresh(); }).catch((e) => toast(hata(e), true)); };
  const calar = k.is_active && (!!k.stream_id || k.yedek);
  const ust = <View style={{ gap: 11, paddingBottom: 12 }}>
    <Card gold={canli(k)} style={{ gap: 8 }}><Between><View style={{ flex: 1 }}><T w={700} s={17}>{durum(k)}</T><Mut>{[canli(k) ? k.title : null, `${k.listeners} dinleyici`, canli(k) && k.started_at ? `${ago(k.started_at)} süredir` : null].filter(Boolean).join(' · ')}</Mut></View>{canli(k) ? <Live /> : null}</Between>{k.description ? <T>{k.description}</T> : null}{k.owner_id ? <Mut>Sahibi {k.owner_name} · kod {k.code}</Mut> : null}
      {dinliyor ? <Mut>{r.phase === 'caliyor' ? 'Dinliyorsun, dinleyicinin duyduğu ses bu.' : r.phase === 'baglaniyor' ? 'Bağlanıyor' : 'Şu an ses gelmiyor'}</Mut> : null}</Card>
    <Row style={{ flexWrap: 'wrap' }} gap={8}>
      {calar ? <Btn small kind={dinliyor ? 'line' : 'gold'} icon={dinliyor ? 'pause' : 'headphones'} title={dinliyor ? 'Dinlemeyi bırak' : 'Dinle'} onPress={() => (dinliyor ? radio.stop() : radio.play(k.id))} /> : null}
      {k.owner_id ? null : <>{k.is_active ? <Btn small kind={calar ? 'line' : 'gold'} icon="broadcast" title={canli(k) ? 'Yayın masasını aç' : 'Yayına başla'} onPress={() => { setKanal(k.id); nav.navigate('Yayın'); }} /> : null}<Btn small kind="line" icon="pencil-simple" title="Düzenle" onPress={() => setDuz(true)} /></>}
      {canli(k) ? <Btn small kind="red" icon="stop" title="Yayını kes" onPress={() => sor('Yayın kesilsin mi?', k.owner_id ? 'Yayın hemen biter. Kanal açık kalır, sahibi yeniden yayın başlatabilir.' : 'Yayın bütün dinleyiciler için biter.', 'Yayını kes', () => yap(() => rpc('stream_end', { p_stream: k.stream_id }), 'Yayın kesildi.'))} /> : null}
      {k.owner_id ? <><Btn small kind={k.is_active ? 'red' : 'line'} icon={k.is_active ? 'prohibit' : 'check-circle'} title={k.is_active ? 'Kanalı durdur' : 'Kanalı yeniden aç'} onPress={() => sor(k.is_active ? 'Kanal durdurulsun mu?' : 'Kanal açılsın mı?', k.is_active ? 'Yayını kesilir, listeden kalkar, sen açana kadar yayın yapamaz.' : 'Sahibi yeniden yayın yapabilir.', k.is_active ? 'Durdur' : 'Aç', () => yap(() => rpc('staff_kanal', { p_channel: k.id, p_active: !k.is_active }), k.is_active ? 'Kanal durduruldu.' : 'Kanal açıldı.'))} />
        <Btn small kind="line" icon="user" title="Sahibini aç" onPress={() => setUye(k.owner_id)} /></> : null}
      {k.owner_id || (me?.rank ?? 0) >= 4 ? <Btn small kind="line" icon="trash" title="Kanalı sil" onPress={() => sor('Kanal silinsin mi?', k.owner_id ? 'Kanal, sohbeti ve takipçileri silinir. Geri alınamaz. Sahibinin hesabı kalır.' : 'Kanal, sohbeti, istekleri ve yayın programı silinir. Geri alınamaz.', 'Sil', () => yap(() => rpc('staff_kanal_sil', { p_channel: k.id }), 'Kanal silindi.', true))} /> : null}</Row>
    <T w={700} k={c.goldL}>Sohbet</T></View>;
  return <Screen title={k.name} back={back} scroll={false}><Mesajlar kanal={k.id} ust={ust} uyeAc={setUye} yaz={k.is_active} />{k.owner_id ? null : <KanalForm id={k.id} open={duz} onClose={() => setDuz(false)} done={yenile} />}</Screen>;
}
