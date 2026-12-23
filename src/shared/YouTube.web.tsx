import React, { useMemo } from 'react';
import { serverNow } from './radio';
export function YouTube({ id, at }: { id: string; at: string | null }) {
  const src = useMemo(() => `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0&start=${at ? Math.max(0, Math.floor((serverNow() - Date.parse(at)) / 1000)) : 0}`, [id, at]);
  return <iframe title="YouTube" src={src} style={{ width: '100%', aspectRatio: '16/9', border: 0, borderRadius: 16 }} allow="autoplay; encrypted-media; fullscreen" allowFullScreen />;
}
