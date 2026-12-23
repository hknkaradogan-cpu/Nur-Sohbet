import React, { useState } from 'react';
import { Image, View } from 'react-native';
import { useAuth } from './auth';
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
    if (mode === 'giris') { await a.signIn(email, pw); onDone?.(); return; }
    if (name.trim().length < 2) return toast('Adını yaz.', true);
    if (pw.length < 8) return toast('Şifre en az 8 karakter olmalı.', true);
    if (!ok) return toast('Devam etmek için kuralları kabul etmelisin.', true);
    if ((await a.signUp(name, email, pw)) === 'girdi') onDone?.(); else setSent('Doğrulama e-postası gönderildi.');
  };
  const google = async () => { if (!(await a.google())) toast('Google ile giriş henüz açılmadı. Şimdilik e-posta ile üye olabilirsin.', true); else onDone?.(); };
  return <Screen back={back}>
    <View style={{ alignItems: 'center', gap: 6, paddingTop: back ? 0 : 26 }}>
      <Image source={IS_ADMIN ? require('../../assets/mark.png') : require('../../assets/splash-user.png')} style={{ width: 150, height: 150 }} resizeMode="contain" />
      <H s={30}>Nur Sohbet</H>{IS_ADMIN ? <T k={c.mut}>Yönetici</T> : null}
      {reason ? <T style={{ textAlign: 'center', marginTop: 6 }}>{reason}</T> : null}
    </View>
    {sent ? <Card gold style={{ gap: 10, padding: 18 }}><Row><Icon n="envelope-simple" k={c.gold} /><T w={700}>{sent}</T></Row><Mut>{email.trim()} adresindeki bağlantıya dokun, sonra buraya dönüp giriş yap. Gelmediyse istenmeyen klasörüne de bak.</Mut><Btn title="Giriş yap" onPress={() => { setSent(''); setMode('giris'); }} /></Card> : <View style={{ gap: 11 }}>
      {mode === 'uye' ? <Field icon="user" placeholder="Adın" value={name} onChangeText={setName} autoComplete="name" maxLength={40} /> : null}
      <Field icon="envelope-simple" placeholder="E-posta" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
      {mode !== 'unuttum' ? <Field icon="lock-simple" placeholder="Şifre" value={pw} onChangeText={setPw} secureTextEntry autoCapitalize="none" autoComplete={mode === 'uye' ? 'new-password' : 'current-password'} onSubmitEditing={() => void submit().catch(() => {})} /> : null}
      {mode === 'uye' ? <Row style={{ minHeight: 44 }}><Btn small kind={ok ? 'gold' : 'line'} title={ok ? 'Kabul edildi' : 'Kabul et'} onPress={() => setOk(!ok)} /><Mut style={{ flex: 1 }}><Mut style={{ textDecorationLine: 'underline', color: c.goldL }} onPress={() => setDoc('kurallar')}>Topluluk kurallarını</Mut>, <Mut style={{ textDecorationLine: 'underline', color: c.goldL }} onPress={() => setDoc('gizlilik')}>gizlilik politikasını</Mut> ve <Mut style={{ textDecorationLine: 'underline', color: c.goldL }} onPress={() => setDoc('kosullar')}>kullanım koşullarını</Mut> kabul ediyorum.</Mut></Row> : null}
      <Btn title={mode === 'uye' ? 'Üye ol' : mode === 'giris' ? 'Giriş yap' : 'Bağlantı gönder'} onPress={submit} />
      {mode !== 'unuttum' ? <Btn kind="line" title="Google ile devam et" onPress={google} /> : null}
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
