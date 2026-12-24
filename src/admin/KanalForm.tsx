import React, { useEffect, useState } from 'react';
import { db, q } from '../shared/api';
import { pickImage } from '../shared/avatar';
import { refresh } from '../shared/radio';
import { Btn, Field, Mut, Sheet, Toggle, useToast } from '../shared/ui';
import { useMe } from './ctx';
export type RK = { id?: string; name: string; description: string | null; logo_url: string | null; sort: number; is_active: boolean };
const slugify = (s: string) => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'kanal';
/** Yönetici kanalı açar ya da düzenler. Bu kanallar kullanıcı uygulamasının ana sayfasında ve Radyo bölümünde görünür. */
export function KanalForm({ id, open, onClose, done }: { id: string | null; open: boolean; onClose: () => void; done: (id: string) => Promise<unknown> }) {
  const [e, setE] = useState<RK | null>(null); const toast = useToast(); const { reload } = useMe();
  useEffect(() => { if (!open) return; if (!id) { setE({ name: '', description: '', logo_url: null, sort: 100, is_active: true }); return; } setE(null); q<RK>(db.from('radio_channels').select('id,name,description,logo_url,sort,is_active').eq('id', id).single()).then(setE).catch(() => { toast('Kanal açılamadı.', true); onClose(); }); }, [open, id]); // eslint-disable-line react-hooks/exhaustive-deps
  const kaydet = async () => {
    const v = { name: e!.name.trim(), description: e!.description?.trim() || null, logo_url: e!.logo_url, sort: e!.sort, is_active: e!.is_active }; let k = id;
    if (k) await q(db.from('radio_channels').update(v).eq('id', k)); else k = (await q<{ id: string }>(db.from('radio_channels').insert({ ...v, slug: `${slugify(v.name)}-${Math.random().toString(36).slice(2, 7)}` }).select('id').single())).id;
    await Promise.all([refresh(), reload()]); onClose(); await done(k); toast(id ? 'Kanal güncellendi.' : 'Kanalın hazır. “Yayına başla” ile yayına geçebilirsin.');
  };
  return <Sheet open={open} onClose={onClose} title={id ? 'Kanalı düzenle' : 'Kendi kanalını aç'}>{e ? <><Field placeholder="Kanal adı" value={e.name} maxLength={40} onChangeText={(x) => setE({ ...e, name: x })} /><Field multiline placeholder="Kanal ne hakkında?" value={e.description ?? ''} maxLength={300} onChangeText={(x) => setE({ ...e, description: x })} />
    <Btn kind="line" icon="image" title={e.logo_url ? 'Kanal resmini değiştir' : 'Kanal resmi seç'} onPress={async () => { const u = await pickImage('channel-logos', 'kanal'); if (u) setE({ ...e, logo_url: u }); }} />
    <Toggle title="Ana sayfada en üstte" sub="Yayına girince kullanıcının ilk gördüğü kanal olur." value={e.sort <= 0} onChange={(v) => setE({ ...e, sort: v ? 0 : 100 })} /><Toggle title="Kullanıcılar görsün" sub="Kapatırsan kanal gizlenir." value={e.is_active} onChange={(v) => setE({ ...e, is_active: v })} />
    <Btn title={id ? 'Kaydet' : 'Kanalı aç'} disabled={e.name.trim().length < 2} onPress={kaydet} /></> : <Mut>Yükleniyor</Mut>}</Sheet>;
}
