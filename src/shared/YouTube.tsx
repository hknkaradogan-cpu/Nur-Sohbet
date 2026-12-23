import React, { useMemo } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import { serverNow } from './radio';
import { Mut } from './ui';
// YouTube'un kendi gömülü oynatıcısı: ses ayrılmaz, video görünür kalır.
export function YouTube({ id, at }: { id: string; at: string | null }) {
  const html = useMemo(() => {
    const start = at ? Math.max(0, Math.floor((serverNow() - Date.parse(at)) / 1000)) : 0;
    return `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><meta name=referrer content="strict-origin-when-cross-origin"><style>*{margin:0}body{background:#000}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style><iframe src="https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0&start=${start}" allow="autoplay; encrypted-media; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  }, [id, at]);
  return <View style={{ gap: 8 }}><View style={{ aspectRatio: 16 / 9, borderRadius: 16, overflow: 'hidden', backgroundColor: '#000' }}>
    <WebView key={id + at} source={{ html, baseUrl: 'https://com.nursohbet.app' }} originWhitelist={['*']} allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} allowsFullscreenVideo style={{ backgroundColor: '#000' }} setSupportMultipleWindows={false} />
  </View><Mut>YouTube videosu yalnızca bu ekran açıkken çalar.</Mut></View>;
}
