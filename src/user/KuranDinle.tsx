import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { Ar, Between, Btn, c, Card, Empty, Field, H, IconBtn, mmss, Mut, Pill, Row, Screen, Sheet, T } from '../shared/ui';
import { fold } from '../shared/yayin/Ekle';
import { KURAN } from './kuranMetni';
import { kuran, OKUYAN, RADYO, useKuran } from './kuranCalar';
import { useNav } from './nav';
export function KuranDinleScreen() {
  const nav = useNav(); const k = useKuran(); const [s, setS] = useState(''); const [who, setWho] = useState(false); const [uyku, setUyku] = useState(false); const [w, setW] = useState(1);
  useEffect(() => kuran.adlariVer(KURAN.map((x) => x.n)), []);
  const list = useMemo(() => KURAN.map((x, i) => ({ ...x, i: i + 1 })).filter((x) => !s || fold(x.n).includes(fold(s.trim())) || String(x.i) === s.trim()), [s]);
  const sure = k.canli ? null : KURAN[(k.sure ?? 1) - 1]; const okuyan = OKUYAN.find((o) => o[0] === k.okuyan)![1];
  const head = <View style={{ gap: 12, paddingBottom: 8 }}>
    <Card gold style={{ gap: 10, alignItems: 'stretch', padding: 16 }}>
      <View style={{ alignItems: 'center' }}>{sure ? <Ar s={30} style={{ textAlign: 'center' }}>{sure.a}</Ar> : null}<T w={700} s={20}>{sure ? `${sure.n} Suresi` : RADYO.find((r) => r[0] === k.canli)?.[1]}</T><Mut>{k.canli ? 'Canlı yayın' : okuyan}</Mut>{k.hata ? <T k="#f0b7a8">Tilavet açılamadı. Bağlantını kontrol et.</T> : k.yukleniyor && k.on ? <Mut>Yükleniyor</Mut> : null}</View>
      {k.canli ? null : <><Pressable accessibilityRole="adjustable" accessibilityLabel={`Konum ${mmss(k.pos * 1000)}`} onLayout={(e) => setW(e.nativeEvent.layout.width)} onPress={(e) => kuran.git(Math.max(0, Math.min(1, e.nativeEvent.locationX / w)))} style={{ height: 28, justifyContent: 'center' }}><View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: '#26365c' }}><View style={{ height: 6, borderRadius: 3, width: `${k.dur ? Math.min(100, (k.pos / k.dur) * 100) : 0}%`, backgroundColor: c.gold }} /></View></Pressable><Between><Mut s={12}>{mmss(k.pos * 1000)}</Mut><Mut s={12}>{k.dur ? mmss(k.dur * 1000) : ''}</Mut></Between></>}
      <Row style={{ justifyContent: 'center' }} gap={20}>{k.canli ? null : <IconBtn n="skip-back" s={27} label="Önceki sure" disabled={(k.sure ?? 1) <= 1} onPress={() => kuran.adim(-1)} />}<View style={{ width: 66, height: 66, borderRadius: 33, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }}><IconBtn n={k.on ? 'pause' : 'play'} s={28} k={c.ink} label={k.on ? 'Tilaveti durdur' : 'Tilaveti çal'} onPress={kuran.gecis} /></View>{k.canli ? null : <IconBtn n="skip-forward" s={27} label="Sonraki sure" disabled={(k.sure ?? 1) >= 114} onPress={() => kuran.adim(1)} />}</Row>
      <Row gap={8}><Btn small kind="line" icon="user" title="Okuyan" style={{ flex: 1 }} onPress={() => setWho(true)} /><Btn small kind="line" icon="clock" title={k.uyku ? 'Süre kurulu' : 'Kapanma süresi'} style={{ flex: 1 }} onPress={() => setUyku(true)} /></Row>
      {sure ? <Btn small kind="text" title="Metnini aç ve takip et" onPress={() => nav.navigate('Sure', { n: k.sure ?? 1 })} /> : null}
    </Card>
    <Row style={{ flexWrap: 'wrap' }} gap={8}>{RADYO.map(([u, n]) => <Pill key={u} title={n} dot on={k.canli === u && k.on} onPress={() => (k.canli === u && k.on ? kuran.dur() : void kuran.radyo(u, n))} />)}</Row>
    <Between><H s={17}>Sureler</H></Between><Field icon="magnifying-glass" placeholder="Sure ara" value={s} onChangeText={setS} />
  </View>;
  return <Screen title="Kur'an Dinle" scroll={false}><FlatList data={list} keyExtractor={(x) => String(x.i)} ListHeaderComponent={head} initialNumToRender={10} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 20 }} ListEmptyComponent={<Empty icon="magnifying-glass" title="Sure bulunamadı" />} ListFooterComponent={<Mut s={12} style={{ textAlign: 'center', paddingTop: 14 }}>Tilavet kaynağı: mp3quran.net</Mut>}
    renderItem={({ item: x }) => { const on = !k.canli && k.sure === x.i; return <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: '#1f2e55', backgroundColor: on ? '#1c2f61' : 'transparent', borderRadius: 10 }}><Pressable accessibilityRole="button" accessibilityLabel={`${x.n} Suresini dinle`} onPress={() => (on && k.on ? kuran.dur() : void kuran.cal(x.i, on ? k.pos : 0))} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, paddingLeft: 8 }}><T w={700} k={c.goldL} style={{ width: 32 }}>{x.i}</T><View style={{ flex: 1 }}><T w={600} s={16}>{x.n}</T><Mut>{x.m ? 'Mekke' : 'Medine'} · {x.v.length} ayet{on && k.on ? ' · çalıyor' : ''}</Mut></View></Pressable><Btn small kind="text" title="Oku" onPress={() => nav.navigate('Sure', { n: x.i })} /></View>; }} />
    <Sheet open={who} onClose={() => setWho(false)} title="Okuyan">{OKUYAN.map(([u, n]) => <Btn key={u} kind={k.okuyan === u ? 'gold' : 'line'} title={n} onPress={() => { kuran.okuyan(u); setWho(false); }} />)}</Sheet>
    <Sheet open={uyku} onClose={() => setUyku(false)} title="Kapanma süresi">{[15, 30, 60, 90].map((d) => <Btn key={d} kind="line" title={`${d} dakika sonra dursun`} onPress={() => { kuran.uyku(d); setUyku(false); }} />)}{k.uyku ? <Btn kind="text" title="Süreyi kaldır" onPress={() => { kuran.uyku(null); setUyku(false); }} /> : null}</Sheet></Screen>;
}
