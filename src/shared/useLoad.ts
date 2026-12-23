import { useCallback, useEffect, useRef, useState } from 'react';
import { hata } from './api';
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null); const [error, setError] = useState<string | null>(null); const n = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(async () => { const i = ++n.current; try { const d = await fn(); if (i === n.current) { setData(d); setError(null); } } catch (e) { if (i === n.current) setError(hata(e)); } }, deps);
  useEffect(() => { void reload(); }, [reload]);
  return { data, setData, error, reload, loading: data === null && !error };
}
export function useTick(ms: number, on = true) { const [, s] = useState(0); useEffect(() => { if (!on) return; const t = setInterval(() => s((x) => x + 1), ms); return () => clearInterval(t); }, [ms, on]); }
