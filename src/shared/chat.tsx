import React, { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { db, q } from './api';
export type Msg = { id: number; channel_id: string; user_id: string | null; author_name: string; kind: string; body: string; is_deleted: boolean; on_air: boolean; created_at: string };
export const KIND: Record<string, string> = { mesaj: '', selam: 'Selam', soru: 'Soru', konu: 'Konu önerisi', hediye: 'Hediye' };
/** channel: tek kanal; ekip için kanal listesi ya da '*' (bütün kanallar). */
export function useChat(channel: string | string[] | null) {
  const all = channel === '*'; const many = Array.isArray(channel) || all; const key = Array.isArray(channel) ? channel.join(',') : channel;
  const [msgs, setMsgs] = useState<Msg[]>([]); const [error, setError] = useState(false);
  const load = useCallback(async () => { if (!key) return; try { const b = db.from('radio_messages').select('*'); setMsgs(await q<Msg[]>((all ? b : many ? b.in('channel_id', key.split(',')) : b.eq('channel_id', key)).order('id', { ascending: false }).limit(60))); setError(false); } catch { setError(true); } }, [key, many, all]);
  useEffect(() => {
    setMsgs([]); if (!key) return; void load(); const ids = key.split(',');
    const ch = db.channel('sohbet-' + Math.random()).on('postgres_changes', { event: '*', schema: 'public', table: 'radio_messages', ...(many ? {} : { filter: `channel_id=eq.${key}` }) }, (p) => {
      const m = p.new as Msg; if (!m?.id || (!all && !ids.includes(m.channel_id))) return;
      setMsgs((o) => (o.some((x) => x.id === m.id) ? o.map((x) => (x.id === m.id ? m : x)) : [m, ...o].sort((a, b) => b.id - a.id).slice(0, 120)));
    }).subscribe((s) => { if (s === 'SUBSCRIBED') void load(); });
    const a = AppState.addEventListener('change', (s) => { if (s === 'active') void load(); });
    return () => { a.remove(); void db.removeChannel(ch); };
  }, [key, many, all, load]);
  return { msgs: msgs.filter((m) => !m.is_deleted), error, reload: load };
}
