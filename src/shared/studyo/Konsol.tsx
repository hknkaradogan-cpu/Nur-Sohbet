import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ImageBackground, Platform, Pressable, ScrollView, Share, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db, hata, Mesaj, q, rpc } from '../api';
import { useAuth } from '../auth';
import { useChat } from '../chat';
import { HediyeSheet } from '../Hediye';
import type { IconName } from '../icons';
import { youtubeId } from '../queue';
import { nowPlaying, refresh, serverNow, setMasa, type Channel } from '../radio';
import { sor } from '../sor';
import { useLoad, useTick } from '../useLoad';
import { Btn, Field, Icon, IconBtn, Mut, Sheet, T, Toggle, useToast } from '../ui';
import { ArsivSheet, djEkle, KuranSheet, TelefondanSheet } from '../yayin/Ekle';
import { gorselKaynak, Resim } from './gorseller';
import * as M from './motor';
import { AcilSessiz, AltCubuk, AltIzgara, type AltOge, Konus, MIKSER_U, MikserPaneli, SohbetPaneli, UstDik, UstSerit, YayinPaneli, type YayinDurumu } from './Paneller';
import { Kilit, Olcer, R, useDurum, Y } from './parcalar';
import { AyarSheet, EfektSheet, FavoriSheet, GecmisSheet, GorselSheet, HakkindaSheet, KayitSheet, type Kaynak, MuzikSheet, parcadan, parcalar, PilSheet, ProfilSheet, SohbetSheet, TelefonSheet, UygulamaSheet } from './Pencereler';
import { KANALLAR, type Parca } from './tur';

type Istek = { id: number; author_name: string; body: string; created_at: string };
type Pencere = Kaynak | 'muzik' | 'yukle' | 'gorsel' | 'efekt' | 'ayar' | 'profil' | 'kayit' | 'sohbet' | 'basla' | 'pil' | 'hediye' | 'gecmis' | 'hakkinda' | 'cikis' | 'kanal' | null;
export type KonsolP = { ch: Channel; ust?: React.ReactNode; back?: () => void; staff: boolean; arsivAc?: () => void; sag?: React.ReactNode; /** Profil ya da yönetim sayfasını açar. */ profil?: () => void };
let pilSoruldu = false;

/** Yayın stüdyosu: solda sohbet, ortada canlı yayın, sağda ses mikseri. Kanalı olan herkes ve yönetim aynı konsolu, aynı ses motorunu kullanır. */
export function Konsol({ ch, ust, back, staff, arsivAc, sag, profil }: KonsolP) {
  const d = useDurum(); const toast = useToast(); const uid = useAuth().session?.user.id; const ic = useSafeAreaInsets(); const { width, height } = useWindowDimensions(); const yatay = width > height; const [boy, setBoy] = useState(0); const [w, setW] = useState<Pencere>(null); const [yt, setYt] = useState(''); const [ad, setAd] = useState(''); const [istek, setIstek] = useState<Istek | null>(null); const [is, setIs] = useState(false); const [surdur, setSurdur] = useState(true); const [kilit, setKilit] = useState(false);
  const s = ch.stream && !ch.stream.is_auto ? ch.stream : null; const canli = !!d.yayin && d.kanalId === ch.id; const giriyor = d.giriyor && d.kanalId === ch.id; const baska = (!!d.yayin || d.giriyor) && d.kanalId !== ch.id; const uzak = !canli && !giriyor && s && s.status !== 'ended' ? s : null; useTick(1000, canli || !!uzak);
  const kapat = () => setW(null); const calis = (f: () => Promise<unknown>) => { if (is) return; setIs(true); void f().catch((e) => toast(hata(e), true)).finally(() => setIs(false)); };
  useEffect(M.ayarlariYukle, []);
  // Kanal bilgisi, istekler, sohbet
  useEffect(() => { setMasa(ch.id); void refresh(); return () => setMasa(null); }, [ch.id]);
  const il = useLoad(() => q<Istek[]>(db.from('radio_requests').select('id,author_name,body,created_at').eq('channel_id', ch.id).eq('status', 'new').order('id', { ascending: false }).limit(30)), [ch.id]); const { reload } = il; const istekler = il.data ?? [];
  const cal = useRef(0); const can = useCallback((n: 'mesaj' | 'istek') => { if (Date.now() - cal.current < (n === 'mesaj' ? 25000 : 6000) || !M.durum().hazir) return; cal.current = Date.now(); M.efekt(n); }, []);
  useEffect(() => { const x = db.channel('istek-' + Math.random()).on('postgres_changes', { event: '*', schema: 'public', table: 'radio_requests', filter: `channel_id=eq.${ch.id}` }, (p) => { if (p.eventType === 'INSERT') can('istek'); void reload(); }).subscribe(); return () => { void db.removeChannel(x); }; }, [ch.id, reload, can]);
  const sohbet = useChat(ch.id); const enSon = sohbet.msgs[0]?.id ?? 0; const onceki = useRef(0);
  useEffect(() => { if (!enSon) return; if (onceki.current && enSon > onceki.current && sohbet.msgs[0]?.user_id !== uid) can('mesaj'); onceki.current = Math.max(onceki.current, enSon); }, [enSon, uid, can]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ekran yönü yalnızca konsolda serbest. Konsol ayrı bir ekransa yatay açılır; kişi dik kullanmayı seçerse öyle hatırlanır.
  const odak = useIsFocused(); const ayri = !!back; const yonSec = (y: 'yatay' | 'dik') => { void ScreenOrientation.lockAsync(y === 'dik' ? ScreenOrientation.OrientationLock.PORTRAIT_UP : ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {}); void AsyncStorage.setItem('konsol-yon', y).catch(() => {}); };
  useEffect(() => { if (Platform.OS === 'web' || !odak) return; let bitti = false; void AsyncStorage.getItem('konsol-yon').catch(() => null).then((y) => { if (bitti) return; if (ayri && y !== 'dik') void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {}); else void ScreenOrientation.unlockAsync().catch(() => {}); }); return () => { bitti = true; void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {}); }; }, [odak, ayri]);
  // Masadan çıkınca yayın yoksa mikser kapanır; yayındaysa arkada sürer
  useEffect(() => () => { const x = M.durum(); if (x.hazir && !x.yayin && !x.giriyor && x.kanalId === ch.id) void M.kapat(); }, [ch.id]);
  useEffect(() => { if (d.uyari) { toast(d.uyari, /kopt|çalınamadı|kapatıldı|durdu/.test(d.uyari)); M.uyariSil(); } }, [d.uyari, toast]);

  const hazirla = () => M.hazirla(ch.id, ch.name);
  const ekle = async (p: Parca[], nasil: 'simdi' | 'sonra' | 'sona') => { await hazirla(); M.listeEkle(p, nasil); if (istek) { await rpc('song_request_set', { p_id: istek.id, p_status: 'queued' }); setIstek(null); await reload(); } };
  const ekleId = async (ids: string[], nasil: 'now' | 'next' | 'add') => { const p = await parcalar(ids); if (!p.length) throw new Mesaj('Parça bulunamadı.'); if (ids.length > 1 && nasil === 'now') { await hazirla(); M.listeDegis(p); } else await ekle(p, nasil === 'now' ? 'simdi' : nasil === 'next' ? 'sonra' : 'sona'); };
  const oynat = () => calis(async () => { await hazirla(); M.oynatDur(); }); const gec = (f: () => void) => () => calis(async () => { await hazirla(); f(); });
  /** Kanalda şu an çalan müzik (sunucudaki liste, istek radyosu ya da kesintisiz yedek yayın). Yayına geçince konsolda kaldığı yerden sürer. */
  const np = nowPlaying(ch); const kanalda = !d.caliyor && !d.uygulama ? np?.item.title ?? (!ch.stream && ch.fallback_url ? ch.fallback_title ?? ch.name : null) : null;
  const devral = () => { const st = ch.stream, n = nowPlaying(ch); if (st && n) { const l = [...st.queue.slice(n.index), ...(st.queue_loop ? st.queue.slice(0, n.index) : [])].map((x) => parcadan({ id: x.id, title: x.title, artist: x.artist, path: x.path, duration_ms: x.ms })); M.devral(st.is_auto && d.liste.length ? l.slice(0, 1) : l, n.offsetMs); } else if (!st && ch.fallback_url) M.devral([{ k: 'yedek:' + ch.id, ad: ch.fallback_title ?? ch.name, alt: 'Kesintisiz yayın', uri: ch.fallback_url }], 0); };
  /** Uygulama kapansa da sürsün: liste sunucudaki sıraya geçer, konsol kapanır. */
  const birak = async (ids: string[], tekrar: boolean) => { const id = s?.id ?? await rpc<string>('stream_start', { p_channel: ch.id, p_title: `${ch.name} yayını`, p_mode: 'music' }); if (canli) await M.yayinKes(); await M.kapat(); await djEkle(id, ids, 'now', tekrar); await refresh(); kapat(); toast(`Liste sunucudan çalıyor. ${Platform.OS === 'web' ? 'Sayfayı' : 'Uygulamayı'} kapatabilirsin.`); };
  const pilBak = () => { if (!pilSoruldu && Platform.OS === 'android' && !M.pil().serbest) { pilSoruldu = true; setW('pil'); } };
  const basla = async () => { const k = surdur && !!kanalda; kapat(); await hazirla(); if (k) devral(); await M.yayinaBasla(ad.trim().length > 1 ? ad.trim() : `${ch.name} yayını`, s?.id ?? null); toast('Yayındasın. Dinleyenler seni birkaç saniye içinde duyar.'); pilBak(); };
  const gecis = async () => { if (!uzak) return; const k = uzak.mode === 'music' && !!np; await hazirla(); if (k) devral(); await M.yayinaBasla(uzak.title, uzak.id); pilBak(); };
  const bitir = () => sor('Yayın bitsin mi?', 'Dinleyiciler için yayın kapanır.', 'Yayını bitir', () => calis(async () => { if (canli) await M.yayiniBitir(); else if (s) { await rpc('stream_end', { p_stream: s.id }); await refresh(); } }));
  const konus = () => calis(async () => { if (!d.konus) await hazirla(); await M.konus(!d.konus); }); const acil = () => { M.acilSessiz(); toast('Mikrofon anında kapatıldı.'); };
  const ortam = () => { if (d.ayar.kanal.ortam.acik) { calis(() => M.ortamAc(false)); return; } sor('Çevrendeki sesler yayına gitsin mi?', 'Ortam açıkken mikrofonun yakınındaki her ses, konuşmasan da dinleyiciye gider.', 'Ortamı aç', () => calis(async () => { await hazirla(); await M.ortamAc(true); })); };
  const ytAc = async () => { const v = youtubeId(yt); if (!v) return toast('Geçerli bir YouTube bağlantısı yapıştır.', true); const id = s?.id ?? await rpc<string>('stream_start', { p_channel: ch.id, p_title: `${ch.name} yayını`, p_mode: 'music' }); if (canli) await M.yayinKes(); await M.kapat(); await rpc('stream_mode', { p_stream: id, p_mode: 'youtube', p_youtube: v }); await refresh(); setYt(''); kapat(); };
  const paylas = () => { const message = `“${ch.name}” ${canli || uzak ? 'şu an yayında' : 'kanalı'}. Nur Dini Sohbet uygulamasında dinle${ch.code ? ` (kanal kodu ${ch.code})` : ''}: https://hknkaradogan-cpu.github.io/Nur-Sohbet/`;
    if (Platform.OS === 'web' && !navigator.share) void navigator.clipboard.writeText(message).then(() => toast('Davet yazısı kopyalandı, istediğin yere yapıştır.')).catch(() => {}); else void Share.share({ message }).catch(() => {}); };
  const cik = () => { if (canli || giriyor) setW('cikis'); else if (back) back(); else yonSec('dik'); };

  const bag: YayinDurumu['bag'] = !canli ? { t: giriyor ? 'Hazırlanıyor' : 'Hazır', r: '#8b97bb', n: 'wifi-high' as IconName } : d.koptu ? { t: 'Koptu', r: '#ff5a5a', n: 'wifi-slash' } : d.bekleyen > 1 ? { t: 'Zayıf', r: '#ffd24a', n: 'wifi-high' } : { t: 'Aktif', r: R.yesil, n: 'wifi-high' };
  const sure = canli ? serverNow() - d.yayinBas : uzak ? serverNow() - Date.parse(uzak.started_at) : null; const gorsel = gorselKaynak(canli || giriyor || !uzak ? d.gorsel : uzak.gorsel); const hataYazi = d.mikHata ?? d.hata; const durum: YayinDurumu = { canli, giriyor, uzak: !!uzak, baska, sure, bag };
  const giden = KANALLAR.filter((x) => (x.ad === 'mikrofon' ? d.konus : x.ad === 'muzik' ? d.ayar.kanal.muzik.acik && (d.caliyor || d.uygulama) : x.ad === 'ortam' && d.ayar.kanal.ortam.acik)).map((x) => x.t).join(', ') || 'ses yok';
  /** Yayının üstünde duran kısa bilgi: başka kanalda yayın, sunucudan çalan liste, hata, yarım kalan yayın. */
  const kart = baska ? <Bilgi t={`Şu an ${d.kanalAd} kanalında yayındasın.`} s="Bu kanala geçmek için önce o yayını bitir."><Btn small kind="red" title="O yayını bitir" onPress={M.yayiniBitir} /></Bilgi> :
    uzak ? <Bilgi t={uzak.mode === 'youtube' ? 'YouTube videosu yayında' : uzak.mode === 'music' ? (np ? `Sunucudan çalıyor: ${np.item.title}` : 'Sunucudaki liste bitti') : 'Yayın açık ama ses bu konsoldan gitmiyor'} s={uzak.mode === 'music' ? 'Konsola geçince müzik kaldığı yerden sürer.' : uzak.mode === 'youtube' ? 'Mikser, video yayındayken kapalıdır.' : 'Uygulama kapanmış ya da başka telefonda açılmış olabilir.'}>
      {uzak.mode === 'music' && np ? <Btn small kind="line" icon="skip-forward" title="Sonraki" onPress={async () => { await rpc('dj_edit', { p_stream: uzak.id, p_action: 'skip' }); await refresh(); }} /> : null}<Btn small icon="faders" title={uzak.mode === 'mic' ? 'Buradan sürdür' : 'Konsola geç'} onPress={gecis} /></Bilgi> :
      hataYazi ? <Bilgi t={hataYazi} s="" uyari>{null}</Bilgi> :
        d.kesildi ? <Bilgi t={d.kesildi === 'coktu' ? 'Geçen yayın yarıda kaldı: uygulama beklenmedik biçimde kapandı.' : d.kesildi === 'dondu' ? (Platform.OS === 'web' ? 'Sayfa arkadayken yayın durdu.' : 'Telefon, uygulama arkadayken yayını durdurdu.') : 'Geçen yayın yarıda kaldı: telefon uygulamayı kapattı.'} s={Platform.OS === 'web' ? 'Yayın boyunca bu sayfa açık, ekran da açık kalmalı.' : d.kesildi === 'coktu' ? 'Yeniden yayına girebilirsin.' : 'Bir izinle bunu önleyebilirsin.'} uyari>{d.kesildi === 'coktu' || Platform.OS === 'web' ? null : <Btn small icon="lightning" title="Düzelt" onPress={() => setW('pil')} />}<Btn small kind="line" title="Kapat" onPress={M.kesildiSil} /></Bilgi> : null;

  const hediyeler: Record<string, number> = {}; const bas = canli ? d.yayinBas : uzak ? Date.parse(uzak.started_at) : serverNow(); sohbet.msgs.forEach((m) => { if (m.kind === 'hediye' && m.user_id !== uid && Date.parse(m.created_at) >= bas) hediyeler[m.body] = (hediyeler[m.body] ?? 0) + 1; });
  const pencereler = <>
    <MuzikSheet open={w === 'muzik'} onClose={kapat} sec={setW} oynat={oynat} birak={birak} /><TelefonSheet open={w === 'tel'} onClose={kapat} ekle={ekle} /><UygulamaSheet open={w === 'uyg'} onClose={kapat} hazirla={hazirla} /><FavoriSheet open={w === 'fav'} onClose={kapat} ekle={ekle} />
    <KuranSheet open={w === 'kuran'} onClose={kapat} ekle={ekleId} sunucu={birak} /><ArsivSheet open={w === 'arsiv'} onClose={() => { kapat(); setIstek(null); }} ekle={ekleId} sunucu={birak} ara={istek?.body ?? ''} telefon={() => setW('yukle')} />
    <TelefondanSheet open={w === 'yukle'} onClose={() => setW('arsiv')} staff={staff} done={refresh} />
    <GorselSheet open={w === 'gorsel'} onClose={kapat} canli={canli} /><EfektSheet open={w === 'efekt'} onClose={kapat} hazirla={hazirla} /><ProfilSheet open={w === 'profil'} onClose={kapat} detay={() => setW('ayar')} /><PilSheet open={w === 'pil'} onClose={() => { M.kesildiSil(); kapat(); }} />
    <AyarSheet open={w === 'ayar'} onClose={kapat} ortam={ortam} pil={() => setW('pil')} birak={arsivAc ? <Btn small kind="line" icon="folder" title="Yüklediğim dosyaları düzenle" onPress={() => { kapat(); arsivAc(); }} /> : null} /><KayitSheet open={w === 'kayit'} onClose={kapat} hazirla={hazirla} canli={canli} />
    <SohbetSheet open={w === 'sohbet'} onClose={kapat} kanal={ch.id} msgs={sohbet.msgs} istekler={istekler} istekBitti={reload} bul={(x) => { setIstek(x); setW('arsiv'); }} /><HediyeSheet open={w === 'hediye'} onClose={kapat} kanal={ch.id} gelen={hediyeler} /><GecmisSheet open={w === 'gecmis'} onClose={kapat} kanal={ch.id} /><HakkindaSheet open={w === 'hakkinda'} onClose={kapat} />
    <Sheet open={w === 'yt'} onClose={kapat} title="YouTube'dan aç"><Field placeholder="YouTube bağlantısı" value={yt} onChangeText={setYt} autoCapitalize="none" /><Mut>Video, dinleyicinin uygulamasında YouTube'un kendi oynatıcısında açılır. Bu sırada mikrofon ve diğer kanallar çalışmaz.</Mut><Btn title="Videoyu yayına al" onPress={ytAc} /></Sheet>
    <Sheet open={w === 'kanal'} onClose={kapat} title="Hangi kanalda yayın yapacaksın?">{ust}<Mut>Seçince konsol o kanala geçer. Yayındaysan önce yayını bitir.</Mut></Sheet>
    <Sheet open={w === 'cikis'} onClose={kapat} title="Konsoldan çık"><Mut>Şu an yayındasın.</Mut><Btn icon="broadcast" title="Yayın sürsün, konsoldan çık" onPress={() => { kapat(); if (back) back(); else yonSec('dik'); }} /><Btn kind="red" icon="stop" title="Yayını bitir ve çık" onPress={async () => { await M.yayiniBitir(); kapat(); if (back) back(); else yonSec('dik'); }} /></Sheet>
    <Sheet open={w === 'basla'} onClose={kapat} title="Yayına başla"><Field placeholder={`${ch.name} yayını`} value={ad} onChangeText={setAd} maxLength={100} />{yatay ? null : <><T w={700}>Dinleyici bunu görecek</T>{gorsel ? <Resim src={gorsel} style={{ borderRadius: 12 }} /> : <Mut>Görsel seçmedin, kanalın resmi görünecek.</Mut>}</>}
      {kanalda ? <Toggle title="Kanalda çalan müzik sürsün" sub={kanalda} value={surdur} onChange={setSurdur} /> : null}<T>Yayına gidecek: <T w={700} k={R.altin}>{kanalda && surdur ? `Müzik${d.konus ? ', Mikrofon' : ''}` : giden}</T></T><Olcer o="c" n={26} h={12} /><Mut>{d.konus ? 'Mikrofonun açık. Yayın başlar başlamaz sesin gider.' : 'Mikrofonun kapalı. KONUŞ düğmesine basınca açılır.'}</Mut><Btn icon="broadcast" title="Yayına gir" onPress={() => calis(basla)} /></Sheet></>;
  const zemin = (icerik: React.ReactNode) => <ImageBackground source={require('../../../assets/bg.jpg')} resizeMode="cover" imageStyle={{ width: '100%', height: '100%' }} style={{ flex: 1, backgroundColor: R.zemin }}><LinearGradient colors={['#081a4fb8', '#030817e6', '#030817f7']} style={{ flex: 1 }}><Kilit.Provider value={setKilit}>{icerik}</Kilit.Provider></LinearGradient>{pencereler}</ImageBackground>;
  const sol: AltOge[] = [{ n: 'user', t: staff ? 'Yönetim' : 'Profilim', on: () => { if (!back) yonSec('dik'); profil?.(); } }, { n: 'star', t: 'Favorilerim', on: () => setW('fav') }, { n: 'clock', t: 'Geçmiş Yayınlar', on: () => setW('gecmis') }], sagda: AltOge[] = [{ n: 'gear-six', t: 'Ayarlar', on: () => setW('ayar') }, { n: 'info', t: 'Hakkında', on: () => setW('hakkinda') }, { n: 'sign-out', t: 'Çıkış', on: cik, kirmizi: true }];
  const panel = { ad: ch.name, gorsel, dinleyen: ch.listeners, d: durum, giden, mesgul: is, gorselAc: () => setW('gorsel'), basla: () => setW('basla'), bitir, paylas, hediye: () => setW('hediye'), muzik: () => setW('muzik'), efekt: () => setW('efekt'), kayit: () => setW('kayit'), onceki: gec(M.geri), sonraki: gec(M.ileri), oynat, kart };
  const sohbetP = { kanal: ch.id, sahip: ch.owner_id, uid, msgs: sohbet.msgs, dinleyen: ch.listeners, istek: istekler.length, istekAc: () => setW('sohbet'), mesajAc: () => setW('sohbet'), cal: (p: Parca) => calis(() => ekle([p], 'simdi')) };

  if (yatay) {
    const pad = 7, W = width - ic.left - ic.right - pad * 2, B = (boy || height - ic.top * 0) - ic.bottom - 8, ara = Math.max(4, B * 0.012); const hU = Math.min(104, W * 0.066, Math.max(36, B * 0.13)), hA = Math.min(86, Math.max(38, B * 0.117)); const govde = B - hU - hA - ara * 2; const sik = (govde - 9) / MIKSER_U.ferah < 20; const u = Math.max(13, (govde - 9) / (sik ? MIKSER_U.sik : MIKSER_U.ferah));
    return zemin(<View key="yatay" onLayout={(e) => setBoy(e.nativeEvent.layout.height)} style={{ flex: 1, paddingLeft: ic.left + pad, paddingRight: ic.right + pad, paddingTop: 4, paddingBottom: ic.bottom + 4, gap: ara }}><StatusBar hidden />
      <UstSerit h={hU} w={W} canli={canli ? 'canli' : giriyor ? 'giriyor' : uzak ? 'acik' : null} dinleyen={ch.listeners} geri={back} kanal={ust ? { ad: ch.name, sec: () => setW('kanal') } : undefined} sag={Platform.OS !== 'web' ? <IconBtn n="device-rotate" s={hU * 0.42} label="Ekranı dik yap" onPress={() => yonSec('dik')} /> : document.fullscreenEnabled ? <IconBtn n="corners-out" s={hU * 0.42} label="Tam ekran" onPress={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})} /> : null} />
      <View style={{ height: govde, flexDirection: 'row', gap: ara * 1.2 }}><SohbetPaneli u={u} gen={W * 0.265} {...sohbetP} style={{ width: W * 0.265 }} /><YayinPaneli u={u} gen={W * 0.43 - ara * 2.4} {...panel} style={{ flex: 1 }} />
        <View style={{ width: W * 0.305 }}>{u > 13 ? <MikserPaneli u={u} gen={W * 0.305} sik={sik} mikrofon={konus} detay={() => setW('ayar')} profil={() => setW('profil')} style={{ flex: 1 }} /> : <ScrollView showsVerticalScrollIndicator={false} scrollEnabled={!kilit}><MikserPaneli u={u} gen={W * 0.305} sik={sik} mikrofon={konus} detay={() => setW('ayar')} profil={() => setW('profil')} /></ScrollView>}</View></View>
      <AltCubuk h={hA} w={W} sol={sol} sag={sagda} orta={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, width: '100%' }}><Konus on={konus} acik={d.konus} canli={canli} h={hA * 0.96} style={{ flex: 1 }} /><AcilSessiz h={hA * 0.96} on={acil} style={{ width: hA * 1.45 }} /></View>} /></View>);
  }
  // Dik ekran: aynı paneller alt alta. KONUŞ ve acil sessiz hep görünür.
  const W = Math.min(width, 640), k = Math.max(0.86, Math.min(1.35, W / 393)), u = 22.5 * k; const kisa = height < 720;
  return zemin(<View key="dik" style={{ flex: 1, paddingTop: ic.top, paddingBottom: back ? ic.bottom : 0 }}><StatusBar style="light" />
    <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 6 }}><UstDik h={(kisa ? 44 : 54) * k} geri={back} sag={sag} /></View>{ust ? <View style={{ paddingHorizontal: 18, paddingTop: 4 }}>{ust}</View> : null}
    <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 44 }}><Y s={19} w={700} k={R.altin} style={{ flex: 1 }}>{ch.name}</Y>{Platform.OS === 'web' ? null : <Pressable accessibilityRole="button" accessibilityLabel="Tam ekran konsol" onPress={() => yonSec('yatay')} style={({ pressed }) => ({ height: 34, borderRadius: 17, borderWidth: 1.2, borderColor: R.cerceve, backgroundColor: '#0b1a47', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 13, opacity: pressed ? 0.7 : 1 })}><Icon n="device-rotate" s={18} k={R.altin} /><Y s={14} w={700}>Tam ekran</Y></Pressable>}</View>
    <ScrollView style={{ flex: 1 }} scrollEnabled={!kilit} keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 10, paddingBottom: 12, gap: 10 }} onLayout={(e) => setBoy(e.nativeEvent.layout.height)}>
      <YayinPaneli u={u} gen={W - 20} {...panel} resimH={Math.min((W - 40) * 9 / 16, kart ? 170 * k : Math.max(118, (boy || 520) * 0.27))} /><MikserPaneli u={u} gen={W - 20} mikrofon={konus} detay={() => setW('ayar')} profil={() => setW('profil')} /><SohbetPaneli u={u} gen={W - 20} {...sohbetP} style={{ height: 380 * k }} /><AltIzgara s={13 * k} l={[...sol, ...sagda]} /></ScrollView>
    <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 7, paddingBottom: 9 }}><Konus on={konus} acik={d.konus} canli={canli} h={60 * k} style={{ flex: 1 }} /><AcilSessiz h={60 * k} on={acil} style={{ width: 84 * k }} /></View></View>);
}
const Bilgi = ({ t, s, uyari, children }: { t: string; s: string; uyari?: boolean; children: React.ReactNode }) => <View style={{ gap: 6, backgroundColor: uyari ? '#5a1a20f7' : '#3a2c0cf7', borderWidth: 1, borderColor: uyari ? '#ff8f8f' : '#e0ad4c', borderRadius: 12, paddingHorizontal: 11, paddingVertical: 7 }}><Y s={13.5} w={700} numberOfLines={3}>{t}</Y>{s ? <Y s={12} k="#eadcb4" numberOfLines={2}>{s}</Y> : null}{children ? <View style={{ flexDirection: 'row', gap: 8 }}>{children}</View> : null}</View>;
