import React, { useEffect, useState } from 'react';
import { Image, Linking, Platform, View } from 'react-native';
import { db, hata } from './api';
import { saglayicilar, useAuth } from './auth';
import { IS_ADMIN } from './config';
import { METIN } from './metinler';
import { Btn, c, Card, Field, H, Icon, Mut, Row, Screen, Sheet, T, useToast } from './ui';

export function AuthScreen({ onDone, onGuest, back, reason }: { onDone?: () => void; onGuest?: () => void; back?: () => void; reason?: string }) {
  const a = useAuth(); const toast = useToast();
  const [mode, setMode] = useState<'giris' | 'uye' | 'unuttum'>('uye');
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [ok, setOk] = useState(false); const [sent, setSent] = useState(''); const [doc, setDoc] = useState<keyof typeof METIN | null>(null);
  const submit = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return toast('Geçerli bir e-posta yaz.', true);
    if (mode === 'unuttum') { await a.forgot(email); setSent('Şifre yenileme bağlantısı gönderildi.'); return; }
    if (mode === 'giris') { try { await a.signIn(email, pw); } catch (e) { if (/not confirmed/i.test((e as Error).message)) { setSent('E-postanı henüz doğrulamadın.'); return; } throw e; } onDone?.(); return; }
    if (name.trim().length < 2) return toast('Adını yaz.', true);
    if (pw.length < 8) return toast('Şifre en az 8 karakter olmalı.', true);
    if (!ok) return toast('Devam etmek için kuralları kabul etmelisin.', true);
    if ((await a.signUp(name, email, pw)) === 'girdi') onDone?.(); else setSent('Doğrulama e-postası gönderildi.');
  };
  const [apple, setApple] = useState(false); useEffect(() => { void saglayicilar().then((x) => setApple(!!x.apple)).catch(() => {}); }, []);
  const google = async () => { if (!(await a.sosyal('google'))) toast('Google ile giriş henüz açılmadı. Şimdilik e-posta ile üye olabilirsin.', true); else onDone?.(); };
  return <Screen back={back}>
    <View style={{ alignItems: 'center', gap: 6, paddingTop: back ? 0 : 26 }}>
      <Image source={IS_ADMIN ? require('../../assets/mark.png') : require('../../assets/splash-user.png')} style={{ width: 150, height: 150 }} resizeMode="contain" />
      <H s={30}>Nur Dini Sohbet</H>{IS_ADMIN ? <T k={c.mut}>Yönetici</T> : null}
      {reason ? <T style={{ textAlign: 'center', marginTop: 6 }}>{reason}</T> : null}
    </View>
    {sent ? <Card gold style={{ gap: 10, padding: 18 }}><Row><Icon n="envelope-simple" k={c.gold} /><T w={700}>{sent}</T></Row><T>1. Telefonundaki posta uygulamasında {email.trim()} hesabını aç.</T><T>2. Supabase Auth adından gelen maildeki bağlantıya dokun.</T><T>3. Buraya dönüp giriş yap.</T><Mut>Göremiyorsan Spam ya da İstenmeyen klasörüne bak.</Mut>{Platform.OS === 'android' ? <Btn kind="line" icon="envelope-simple" title="Posta uygulamasını aç" onPress={async () => { const I = require('expo-intent-launcher') as typeof import('expo-intent-launcher'); await I.startActivityAsync('android.intent.action.MAIN', { category: 'android.intent.category.APP_EMAIL', flags: 268435456 }).catch(() => Linking.openURL('https://mail.google.com')); }} /> : null}{mode !== 'unuttum' ? <Btn kind="text" title="Maili tekrar gönder" onPress={async () => { const { error } = await db.auth.resend({ type: 'signup', email: email.trim() }); toast(error ? hata(error) : 'Yeni mail gönderildi.', !!error); }} /> : null}<Btn title="Giriş yap" onPress={() => { setSent(''); setMode('giris'); }} /></Card> : <View style={{ gap: 11 }}>
      {mode === 'uye' ? <Field icon="user" placeholder="Adın" value={name} onChangeText={setName} autoComplete="name" maxLength={40} /> : null}
      <Field icon="envelope-simple" placeholder="E-posta" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
      {mode !== 'unuttum' ? <Field icon="lock-simple" placeholder="Şifre" value={pw} onChangeText={setPw} secureTextEntry autoCapitalize="none" autoComplete={mode === 'uye' ? 'new-password' : 'current-password'} onSubmitEditing={() => void submit().catch(() => {})} /> : null}
      {mode === 'uye' ? <Row style={{ minHeight: 44 }}><Btn small kind={ok ? 'gold' : 'line'} title={ok ? 'Kabul edildi' : 'Kabul et'} onPress={() => setOk(!ok)} /><Mut style={{ flex: 1 }}><Mut style={{ textDecorationLine: 'underline', color: c.goldL }} onPress={() => setDoc('kurallar')}>Topluluk kurallarını</Mut>, <Mut style={{ textDecorationLine: 'underline', color: c.goldL }} onPress={() => setDoc('gizlilik')}>gizlilik politikasını</Mut> ve <Mut style={{ textDecorationLine: 'underline', color: c.goldL }} onPress={() => setDoc('kosullar')}>kullanım koşullarını</Mut> kabul ediyorum.</Mut></Row> : null}
      <Btn title={mode === 'uye' ? 'Üye ol' : mode === 'giris' ? 'Giriş yap' : 'Bağlantı gönder'} onPress={submit} />
      {mode !== 'unuttum' ? <><Btn kind="line" title="Google ile devam et" onPress={google} />{apple ? <Btn kind="line" title="Apple ile devam et" onPress={async () => { if (await a.sosyal('apple')) onDone?.(); }} /> : null}</> : null}
      <Btn kind="text" title={mode === 'uye' ? 'Zaten üyeyim, giriş yap' : 'Yeni hesap oluştur'} onPress={() => setMode(mode === 'uye' ? 'giris' : 'uye')} />
      {mode === 'giris' ? <Btn kind="text" title="Şifremi unuttum" onPress={() => setMode('unuttum')} /> : null}
      {onGuest ? <Btn kind="text" title="Misafir olarak devam et" onPress={onGuest} /> : null}
    </View>}
    <Sheet open={!!doc} onClose={() => setDoc(null)} title={doc ? METIN[doc][0] : ''}>{doc ? METIN[doc][1].split('\n\n').map((x) => <T key={x}>{x}</T>) : null}</Sheet>
  </Screen>;
}
export function NewPassword() {
  const a = useAuth(); const toast = useToast(); const [pw, setPw] = useState('');
  return <Screen title="Yeni şifre"><T>Hesabın için yeni bir şifre belirle.</T><Field icon="lock-simple" placeholder="Yeni şifre" secureTextEntry value={pw} onChangeText={setPw} autoCapitalize="none" autoComplete="new-password" />
    <Btn title="Şifreyi kaydet" disabled={pw.length < 8} onPress={async () => { await a.setPassword(pw); toast('Şifren değişti.'); }} /><Mut>En az 8 karakter.</Mut></Screen>;
}
