import * as IntentLauncher from 'expo-intent-launcher';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Image, Linking, Platform, View } from 'react-native';
import { apkKur } from '../shared/update';
import { Btn, c, Card, Mut, Row, T, useToast } from '../shared/ui';

const PAKET = 'com.nurvakti.global'; const SITE = 'https://hknkaradogan-cpu.github.io/Ezanvakti/';
/** By-Hkn'in ezan uygulamasının tanıtımı. Dokununca son sürüm iner ve kurulum açılır; kuruluysa uygulama açılır. */
export function NamazVaktiReklam() {
  const toast = useToast(); const [kurulu, setKurulu] = useState(false); const [pct, setPct] = useState<number | null>(null);
  const bak = useCallback(() => { if (Platform.OS === 'android') void IntentLauncher.getApplicationIconAsync(PAKET).then((x) => setKurulu(!!x)).catch(() => setKurulu(false)); }, []);
  useEffect(() => { bak(); const s = AppState.addEventListener('change', (x) => { if (x === 'active') bak(); }); return () => s.remove(); }, [bak]);
  const bas = async () => {
    if (pct !== null) return; if (kurulu) { IntentLauncher.openApplication(PAKET); return; }
    if (Platform.OS !== 'android') { await Linking.openURL(SITE); return; }
    try { const v = (await fetch(`${SITE}version.json?t=${Math.floor(Date.now() / 300000)}`).then((r) => { if (!r.ok) throw new Error('fetch ' + r.status); return r.json(); })) as { code: number; apk: string }; await apkKur(SITE + v.apk, `namaz-vakti-${v.code}.apk`, setPct); }
    catch { toast('Uygulama içinde indirilemedi, indirme sayfası açılıyor.', true); await Linking.openURL(SITE + 'indir.html').catch(() => {}); }
  };
  return <Card gold onPress={() => void bas()} style={{ gap: 10 }}><Row gap={12}><Image source={require('../../assets/namaz-vakti.png')} accessible={false} style={{ width: 52, height: 52, borderRadius: 13 }} /><View style={{ flex: 1 }}><T w={700} s={16}>Namaz Vakti</T><Mut>Ezan sesi, kıble ve vakitler. Ücretsiz.</Mut></View><Btn small icon={kurulu ? undefined : 'download-simple'} title={kurulu ? 'Aç' : 'İndir'} disabled={pct !== null} onPress={() => void bas()} /></Row>
    {pct !== null ? <View accessibilityLabel={`İndirildi yüzde ${Math.round(pct * 100)}`} style={{ height: 8, borderRadius: 4, backgroundColor: '#26365c', overflow: 'hidden' }}><View style={{ height: 8, width: `${pct * 100}%`, backgroundColor: c.gold }} /></View> : null}</Card>;
}
