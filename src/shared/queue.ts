export type QueueItem = { k: string; id: string; title: string; artist: string | null; path: string; ms: number; by?: string };
export type Stream = {
  id: string; channel_id: string; mode: 'mic' | 'music' | 'youtube'; status: 'live' | 'paused' | 'ended';
  title: string; host: string | null; description: string | null;
  queue: QueueItem[]; queue_at: string | null; queue_loop: boolean;
  youtube_id: string | null; youtube_at: string | null; paused_at: string | null;
  started_at: string; ended_at: string | null; peak_listeners: number; is_auto?: boolean;
  /** Yayın stüdyosu: paylaşılan görsel, yayıncının mikrofonu, o an çalan parça. */ gorsel?: string | null; mik_acik?: boolean; calan?: string | null;
};
export type Cursor = { index: number; item: QueueItem; offsetMs: number; startsAt: number };

/** Sunucu saatine göre sıranın neresindeyiz? Herkes aynı hesabı yaptığı için aynı anda aynı yeri duyar. */
export function cursor(s: Pick<Stream, 'queue' | 'queue_at' | 'queue_loop' | 'paused_at'>, serverNow: number): Cursor | null {
  if (!s.queue_at || !s.queue.length) return null;
  const total = s.queue.reduce((n, q) => n + q.ms, 0);
  const t = s.paused_at ? Date.parse(s.paused_at) : serverNow;
  let el = Math.max(0, t - Date.parse(s.queue_at));
  if (el >= total) { if (!s.queue_loop) return null; el %= total; }
  let i = 0;
  while (el >= s.queue[i].ms) el -= s.queue[i++].ms;
  return { index: i, item: s.queue[i], offsetMs: el, startsAt: t - el };
}
export function youtubeId(text: string): string | null {
  const m = text.trim().match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/) ?? text.trim().match(/^([A-Za-z0-9_-]{11})$/);
  return m ? m[1] : null;
}
export function trackTitle(file: string) {
  return file.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').replace(/^\s*\d{1,3}\s*[-.)]\s*/, '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'İsimsiz';
}
