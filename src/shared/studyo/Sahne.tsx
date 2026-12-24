import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useState } from 'react';
import { ImageBackground, useWindowDimensions, View } from 'react-native';
import { useChat } from '../chat';
import { enIyi, nowPlaying, radio, sahneModu, serverNow, useRadio } from '../radio';
import { Root } from '../Root';
import { T } from '../ui';
import { useTick } from '../useLoad';
import { gorselKaynak } from './gorseller';
import { sahneye } from './motor';
import { AcilSessiz, AltCubuk, type AltOge, Konus, MIKSER_U, MikserPaneli, SohbetPaneli, UstDik, UstSerit, YayinPaneli, type YayinDurumu } from './Paneller';
import { R, useDurum } from './parcalar';
import { KANALLAR } from './tur';
import { vitrinIzle } from './vitrin';

const bos = () => {}; const ilkAd = (a: string) => a.trim().split(/\s+/)[0] || 'Misafir';
const SOL: AltOge[] = [{ n: 'user', t: 'Profilim', on: bos }, { n: 'star', t: 'Favorilerim', on: bos }, { n: 'clock', t: 'Geçmiş Yayınlar', on: bos }], SAG: AltOge[] = [{ n: 'gear-six', t: 'Ayarlar', on: bos }, { n: 'info', t: 'Hakkında', on: bos }, { n: 'sign-out', t: 'Çıkış', on: bos, kirmizi: true }];
/**
 * Yayın sahnesi: TikTok LIVE Studio gibi programların "Bağlantı" kaynağına verilen sayfa (site/sahne/ buraya yönlendirir). Yayın konsolunun aynısını gösterir, kanalın sesini çalar.
 * Düğmeler çalışmaz, giriş istemez. Yazanların yalnızca ilk adı görünür, profil fotoğrafı görünmez. Adres: ?sahne=<kanal> · &sohbet=0 · &ses=0 · &dik · &yatay
 */
function Sahne() {
  const p = useMemo(() => new URLSearchParams(window.location.search), []); const istek = p.get('sahne') ?? '', sesli = p.get('ses') !== '0', sohbetVar = p.get('sohbet') !== '0';
  const r = useRadio(); const d = useDurum(); const { width: gw, height: gh } = useWindowDimensions(); const [bagli, setBagli] = useState(false); const [dokun, setDokun] = useState(false);
  const ch = r.channels.find((c) => c.id === istek || c.slug === istek) ?? (istek ? null : enIyi(r.channels)); const id = ch?.id ?? (/^[0-9a-f-]{36}$/.test(istek) ? istek : null); const s = ch?.stream ?? null;
  useEffect(sahneModu, []);
  useEffect(() => { if (!id) return; setBagli(false); return vitrinIzle(id, () => setBagli(true)); }, [id]);
  useEffect(() => { if (!id) return; const cal = () => { setDokun(false); void radio.play(id); }; if (sesli) cal(); else radio.select(id); if (!sesli) return; window.addEventListener('pointerdown', cal); return () => window.removeEventListener('pointerdown', cal); }, [id, sesli]);
  const canli = s?.status === 'live' && s.mode === 'mic', uzak = s?.status === 'live' && !canli, calan = (canli ? s.calan : nowPlaying(ch)?.item.title) ?? null, mik = canli && !!s.mik_acik; useTick(1000, canli || uzak);
  // Tarayıcı sesi kendiliğinden başlatmazsa kısa bir süre söylenir, sonra yazı ekrandan kalkar
  useEffect(() => { if (!sesli || !canli || r.phase === 'caliyor' || navigator.userActivation?.hasBeenActive !== false) { setDokun(false); return; } const a = setTimeout(() => setDokun(true), 8000), b = setTimeout(() => setDokun(false), 24000); return () => { clearTimeout(a); clearTimeout(b); }; }, [sesli, canli, r.phase]);
  // Çalan parçanın adı sunucudan gelir. Konsoldan haber gelmiyorsa düğmelerin hâli de sunucudaki yayın bilgisinden kurulur.
  useEffect(() => { sahneye({ liste: calan ? [{ k: 'sahne', ad: calan, uri: '' }] : [], sira: calan ? 0 : -1, ...(bagli ? {} : { konus: mik, mikAcik: mik, caliyor: !!calan, uygulama: false, hazir: false }) }); }, [calan, mik, bagli]);
  const sohbet = useChat(sohbetVar ? id : null); const msgs = useMemo(() => sohbet.msgs.map((m) => ({ ...m, author_name: ilkAd(m.author_name), user_id: m.user_id && m.user_id === ch?.owner_id ? m.user_id : null })), [sohbet.msgs, ch?.owner_id]);
  const dik = p.has('dik') || (!p.has('yatay') && gw < gh); const ad = ch?.name ?? '', dinleyen = ch?.listeners ?? 0;
  const durum: YayinDurumu = { canli, giriyor: false, uzak, baska: false, sure: s && (canli || uzak) ? serverNow() - Date.parse(s.started_at) : null, bag: canli || uzak ? { t: 'Aktif', r: R.yesil, n: 'wifi-high' } : { t: 'Hazır', r: '#8b97bb', n: 'wifi-high' } };
  const giden = KANALLAR.filter((x) => (x.ad === 'mikrofon' ? d.konus : x.ad === 'muzik' ? d.ayar.kanal.muzik.acik && (d.caliyor || d.uygulama || uzak) : x.ad === 'ortam' && d.ayar.kanal.ortam.acik)).map((x) => x.t).join(', ') || 'ses yok';
  const yayin = { ad, gorsel: gorselKaynak((canli || uzak ? s?.gorsel : d.gorsel) ?? 'hazir:kabe-aksam'), dinleyen, d: durum, giden, mesgul: false, gorselAc: bos, basla: bos, bitir: bos, paylas: bos, hediye: bos, muzik: bos, efekt: bos, kayit: bos, onceki: bos, sonraki: bos, oynat: bos };
  const yazi = { kanal: id ?? '', sahip: ch?.owner_id ?? null, uid: undefined, msgs, dinleyen, istek: 0, istekAc: bos, mesajAc: bos, cal: bos }; const mikser = { mikrofon: bos, detay: bos, profil: bos };
  const zemin = (x: React.ReactNode) => <ImageBackground source={require('../../../assets/bg.jpg')} resizeMode="cover" imageStyle={{ width: '100%', height: '100%' }} style={{ flex: 1, backgroundColor: R.zemin, overflow: 'hidden' }}><LinearGradient colors={['#081a4fb8', '#030817e6', '#030817f7']} style={{ flex: 1 }}><View pointerEvents="none" style={{ flex: 1 }}>{ch || r.failed ? x : null}</View></LinearGradient>
    {dokun ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12, backgroundColor: '#000c', alignItems: 'center' }}><T w={700}>Sesi açmak için sayfaya bir kez dokun</T></View> : null}</ImageBackground>;
  if (dik) { // 9:16: üstte yayın, altta sohbet ile ses ayarları yan yana. TikTok üstte ad ve izleyiciyi gösterdiği için logo biraz aşağıdan başlar
    const o = gw / 480, H = gh / o, bosluk = Math.max(6, H * 0.045), kalan = H - bosluk - 54 - 50 - 30; const iki = sohbetVar, u = Math.max(9, Math.min(iki ? 17.2 : 18, (kalan - 142 - 165 - 9) / MIKSER_U.ferah)), mH = u * MIKSER_U.ferah + 9, gen = iki ? 236 : 466;
    return zemin(<View style={{ width: 480, height: H, transform: [{ scale: o }], transformOrigin: 'top left', paddingHorizontal: 7, paddingTop: bosluk, paddingBottom: 6, gap: 6 }}><UstDik h={54} />
      <YayinPaneli u={20} gen={466} {...yayin} resimH={Math.max(120, Math.min(262, kalan - 142 - mH))} />
      <View style={{ flex: 1, flexDirection: 'row', gap: 6 }}>{iki ? <SohbetPaneli u={u} gen={224} {...yazi} style={{ width: 224 }} /> : null}<View style={{ width: gen }}><MikserPaneli u={u} gen={gen} {...mikser} style={{ flex: 1 }} /></View></View>
      <View style={{ flexDirection: 'row', gap: 7 }}><Konus on={bos} acik={d.konus} canli={canli} h={50} style={{ flex: 1 }} /><AcilSessiz h={50} on={bos} style={{ width: 74 }} /></View></View>);
  }
  const pad = 7, W = gw - pad * 2, B = gh - 8, ara = Math.max(4, B * 0.012); const hU = Math.min(104, W * 0.066, Math.max(36, B * 0.13)), hA = Math.min(86, Math.max(38, B * 0.117)), govde = B - hU - hA - ara * 2, sik = (govde - 9) / MIKSER_U.ferah < 20, u = Math.max(10, (govde - 9) / (sik ? MIKSER_U.sik : MIKSER_U.ferah)), sG = sohbetVar ? W * 0.265 : 0;
  return zemin(<View style={{ flex: 1, paddingHorizontal: pad, paddingVertical: 4, gap: ara }}><UstSerit h={hU} w={W} canli={canli ? 'canli' : uzak ? 'acik' : null} dinleyen={dinleyen} kanal={{ ad, sec: bos }} />
    <View style={{ height: govde, flexDirection: 'row', gap: ara * 1.2 }}>{sohbetVar ? <SohbetPaneli u={u} gen={sG} {...yazi} style={{ width: sG }} /> : null}<YayinPaneli u={u} gen={W * 0.695 - sG - ara * 2.4} {...yayin} style={{ flex: 1 }} /><View style={{ width: W * 0.305 }}><MikserPaneli u={u} gen={W * 0.305} sik={sik} {...mikser} style={{ flex: 1 }} /></View></View>
    <AltCubuk h={hA} w={W} sol={SOL} sag={SAG} orta={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, width: '100%' }}><Konus on={bos} acik={d.konus} canli={canli} h={hA * 0.96} style={{ flex: 1 }} /><AcilSessiz h={hA * 0.96} on={bos} style={{ width: hA * 1.45 }} /></View>} /></View>);
}
export default function SahneSayfasi() { return <Root><Sahne /></Root>; }
