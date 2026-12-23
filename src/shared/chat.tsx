import React, { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { db, q } from './api';
export type Msg = { id: number; channel_id: string; user_id: string | null; author_name: string; kind: string; body: string; is_deleted: boolean; on_air: boolean; created_at: string };
export const KIND: Record<string, string> = { mesaj: '', selam: 'Selam', soru: 'Soru', konu: 'Konu önerisi' };
export function useChat(channel: string | null) {
  const [msgs, setMsgs] = useState<Msg[]>([]); const [error, setError] = useState(false);
  const load = useCallback(async () => { if (!channel) return; try { setMsgs(await q<Msg[]>(db.from('radio_messages').select('*').eq('channel_id', channel).order('id', { ascending: false }).limit(60))); setError(false); } catch { setError(true); } }, [channel]);
  useEffect(() => {
    setMsgs([]); if (!channel) return; void load();
    const ch = db.channel('sohbet-' + channel + Math.random()).on('postgres_changes', { event: '*', schema: 'public', table: 'radio_messages', filter: `channel_id=eq.${channel}` }, (p) => {
      const m = p.new as Msg; if (!m?.id) return;
      setMsgs((o) => (o.some((x) => x.id === m.id) ? o.map((x) => (x.id === m.id ? m : x)) : [m, ...o].sort((a, b) => b.id - a.id).slice(0, 120)));
    }).subscribe((s) => { if (s === 'SUBSCRIBED') void load(); });
    const a = AppState.addEventListener('change', (s) => { if (s === 'active') void load(); });
    return () => { a.remove(); void db.removeChannel(ch); };
  }, [channel, load]);
  return { msgs: msgs.filter((m) => !m.is_deleted), error, reload: load };
}
