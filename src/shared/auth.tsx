import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { db, q } from './api';
import { IS_ADMIN, SUPABASE_KEY, SUPABASE_URL } from './config';

WebBrowser.maybeCompleteAuthSession();
export type Profile = { id: string; username: string | null; display_name: string; avatar_url: string | null; bio: string | null };
const redirect = () => (Platform.OS === 'web' ? window.location.origin + window.location.pathname : `${IS_ADMIN ? 'nursohbetstudyo' : 'nursohbet'}://giris`);

/** Supabase'te hangi hesapla girişler açık? */
export const saglayicilar = (): Promise<Record<string, boolean>> => fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } }).then((r) => r.json()).then((s) => s?.external ?? {});

type Ctx = {
  ready: boolean; session: Session | null; profile: Profile | null; recovering: boolean;
  signUp(name: string, email: string, password: string): Promise<'onay' | 'girdi'>;
  signIn(email: string, password: string): Promise<void>; sosyal(p: 'google' | 'apple'): Promise<boolean>;
  forgot(email: string): Promise<void>; setPassword(p: string): Promise<void>; signOut(): Promise<void>; reload(): Promise<void>;
};
const C = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(C);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [recovering, setRecovering] = useState(false);
  const uid = session?.user.id;

  const reload = useCallback(async () => {
    if (!uid) return setProfile(null);
    setProfile(await q<Profile>(db.from('profiles').select('id,username,display_name,avatar_url,bio').eq('id', uid).maybeSingle()).catch(() => null));
  }, [uid]);
  useEffect(() => { void reload(); }, [reload]);

  // Doğrulama, şifre yenileme ve Google dönüş bağlantıları
  const open = useCallback(async (url: string | null) => {
    if (!url || Platform.OS === 'web') return;
    const p = Linking.parse(url).queryParams ?? {};
    if (typeof p.code !== 'string') return;
    const { data } = await db.auth.exchangeCodeForSession(p.code);
    if ((data as { redirectType?: string } | null)?.redirectType === 'recovery' || p.sifre) setRecovering(true);
  }, []);
  useEffect(() => {
    db.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); }).catch(() => setReady(true));
    const { data } = db.auth.onAuthStateChange((e, s) => { setSession(s); if (e === 'PASSWORD_RECOVERY') setRecovering(true); });
    void Linking.getInitialURL().then(open);
    const l = Linking.addEventListener('url', (e) => void open(e.url));
    return () => { data.subscription.unsubscribe(); l.remove(); };
  }, [open]);

  const value = useMemo<Ctx>(() => ({
    ready, session, profile, recovering, reload,
    async signUp(name, email, password) {
      const { data, error } = await db.auth.signUp({ email: email.trim(), password, options: { data: { display_name: name.trim() }, emailRedirectTo: redirect() } });
      if (error) throw error;
      if (data.user && data.user.identities?.length === 0) throw new Error('already registered');
      return data.session ? 'girdi' : 'onay';
    },
    async signIn(email, password) { const { error } = await db.auth.signInWithPassword({ email: email.trim(), password }); if (error) throw error; },
    async sosyal(provider) {
      if (!(await saglayicilar())[provider]) return false;
      const web = Platform.OS === 'web';
      const { data, error } = await db.auth.signInWithOAuth({ provider, options: { redirectTo: redirect(), skipBrowserRedirect: !web } });
      if (error) throw error;
      if (!web && data.url) { const r = await WebBrowser.openAuthSessionAsync(data.url, redirect()); if (r.type === 'success') await open(r.url); }
      return true;
    },
    async forgot(email) { const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirect() + (Platform.OS === 'web' ? '' : '?sifre=1') }); if (error) throw error; },
    async setPassword(p) { const { error } = await db.auth.updateUser({ password: p }); if (error) throw error; setRecovering(false); },
    async signOut() { setRecovering(false); await db.auth.signOut({ scope: 'local' }); },
  }), [ready, session, profile, recovering, reload, open]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
