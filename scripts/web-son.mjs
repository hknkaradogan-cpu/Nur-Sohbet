// Web çıktısının son hâli: Türkçe sayfa, telefonun ana ekranına eklenebilsin diye simge ve ad, yönetici sayfası arama motorlarına kapalı.
// Kullanım: node scripts/web-son.mjs <klasör> <user|admin> <yol öneki>
// Kullanıcı APK'sı siteye indir dalından eklenir (web.yml); dosya adı her sürümde değişir ki eski dosya önbellekten gelmesin.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
const [, , dir, v, taban = ''] = process.argv; const ad = v === 'admin' ? 'Nur Yönetim' : 'Nur Dini Sohbet', kisa = v === 'admin' ? 'Nur Yönetim' : 'Nur Sohbet';
for (const b of [180, 192, 512]) copyFileSync(`assets/web/${v}-${b}.png`, `${dir}/ikon-${b}.png`);
writeFileSync(`${dir}/manifest.webmanifest`, JSON.stringify({ name: ad, short_name: kisa, lang: 'tr', start_url: `${taban}/`, scope: `${taban}/`, display: 'standalone', background_color: '#050b1e', theme_color: '#050b1e', icons: [192, 512].map((b) => ({ src: `${taban}/ikon-${b}.png`, sizes: `${b}x${b}`, type: 'image/png' })) }));
let s = readFileSync(`${dir}/index.html`, 'utf8'); const d = (a, b) => { if (!s.includes(a)) throw new Error('index.html beklenen gibi değil: ' + a); s = s.replace(a, b); };
d('<html lang="en">', '<html lang="tr">'); d('initial-scale=1, shrink-to-fit=no', 'initial-scale=1, viewport-fit=cover, shrink-to-fit=no'); d('You need to enable JavaScript to run this app.', 'Bu sayfa için tarayıcıda JavaScript açık olmalı.');
d('</head>', `<link rel="manifest" href="${taban}/manifest.webmanifest"/><link rel="apple-touch-icon" href="${taban}/ikon-180.png"/><meta name="theme-color" content="#050b1e"/><meta name="mobile-web-app-capable" content="yes"/><meta name="apple-mobile-web-app-capable" content="yes"/><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/><meta name="apple-mobile-web-app-title" content="${kisa}"/>${v === 'admin' ? '<meta name="robots" content="noindex,nofollow"/>' : ''}<style>html,body{background:#050b1e;overscroll-behavior:none}body{-webkit-tap-highlight-color:transparent}*{scrollbar-width:thin;scrollbar-color:#3a4f8c transparent}</style></head>`);
writeFileSync(`${dir}/index.html`, s); console.log(`${dir}: ${ad} hazır`);
