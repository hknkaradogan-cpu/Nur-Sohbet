// iPhone'un tarayıcı motoru (WebKit) ile konsol: giriş, dosyadan müzik, yayın. Sahte mikrofon bu motorda olmadığı için konuşma Chrome'da sınanır (web-e2e.mjs).
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { devices, webkit } from 'playwright';
const dir = path.resolve('dist-user'), port = 8183, TUR = { '.js': 'text/javascript', '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.json': 'application/json', '.mp3': 'audio/mpeg' };
http.createServer((q, r) => { let f = path.join(dir, decodeURIComponent(q.url.split('?')[0])); if (!existsSync(f) || statSync(f).isDirectory()) f = path.join(dir, 'index.html'); r.writeHead(200, { 'content-type': TUR[path.extname(f)] ?? 'application/octet-stream' }); createReadStream(f).pipe(r); }).listen(port);
if (!existsSync('/tmp/Telefon_Ilahisi.mp3')) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=500:duration=3000', '-af', 'volume=8dB', '-b:a', '64k', '/tmp/Telefon_Ilahisi.mp3']);
const b = await webkit.launch(); const c = await b.newContext({ ...devices['iPhone 13'], locale: 'tr-TR' }); const g = await c.newPage(); let F = 0; const de = (x, m) => { console.log(x ? 'GECTI' : 'KALDI', m); if (!x) F = 1; };
g.on('pageerror', (e) => { console.log('SAYFA HATASI', e.message.slice(0, 300)); F = 1; }); g.on('console', (m) => { if (m.type() === 'error') console.log('konsol:', m.text().slice(0, 240)); }); g.on('dialog', (d) => void d.accept());
const foto = (a) => g.screenshot({ path: `kanit/iphone-${a}.png` }); const bul = (t) => g.locator(`[aria-label="${t}"]:visible, [placeholder="${t}"]:visible`).last(); const dokun = async (t, ms = 30000) => { await bul(t).waitFor({ timeout: ms }); await g.waitForTimeout(350); await bul(t).tap(); await g.waitForTimeout(450); };
const sql = (x) => execFileSync('psql', [process.env.DB_URL, '-Atc', x]).toString().trim();
sql("update radio_streams set status='ended', ended_at=now() where status<>'ended' and not is_auto");
try {
  await g.goto(`http://127.0.0.1:${port}/`); await dokun('Zaten üyeyim, giriş yap', 60000); await bul('Şifremi unuttum').waitFor({ timeout: 10000 }); await bul('E-posta').fill('ali@test.dev'); await bul('Şifre').fill(process.env.TEST_PW); await dokun('Giriş yap'); await dokun('Sohbet', 40000);
  if (!sql('select 1 from radio_channels where owner_id is not null limit 1')) { await dokun('Kanalımı kur', 40000); await bul('Kanal adı').fill('Ali Gonul Kanali'); await dokun('Kanalı kur'); } await dokun('Yayın yap', 40000); await bul('Yayını Başlat').waitFor({ timeout: 30000 }); await foto('konsol'); const slug = sql('select slug from radio_channels where owner_id is not null limit 1');
  await dokun('Müzik seç ve listeyi aç'); await dokun('Dosyalarım'); const [fc] = await Promise.all([g.waitForEvent('filechooser', { timeout: 15000 }), dokun('Dosyaları seç')]); await fc.setFiles('/tmp/Telefon_Ilahisi.mp3'); await bul('Müziği duraklat').waitFor({ timeout: 20000 }); await g.waitForTimeout(1500); await foto('caliyor');
  await dokun('Yayını Başlat'); await dokun('Yayına gir'); await bul('Yayını Durdur').waitFor({ timeout: 60000 }); await g.waitForTimeout(42000); await foto('yayinda'); execFileSync('node', ['--experimental-strip-types', 'scripts/e2e.ts', 'olc', 'iphone', slug, '500'], { stdio: 'inherit' });
  { const m = await (await fetch(`${process.env.API_URL}/functions/v1/radyo/${slug}.m3u8`)).text(); const l = []; for (const u of m.split('\n').filter((x) => /^http/.test(x))) l.push(Buffer.from(await (await fetch(u.replace(/^https?:\/\/[^/]+/, process.env.API_URL))).arrayBuffer()).subarray(73)); writeFileSync('kanit/iphone.aac', Buffer.concat(l)); }
  const o = JSON.parse(readFileSync('/tmp/olc.json', 'utf8')).find((x) => x.ad === 'iphone'); de(o.ton > -22 && o.enUst - o.enAz < 2, `iPhone motoru: ilahi %90 yayında, ${o.ton} dB, en düşük ${o.enAz}`); de(o.calan === 'Telefon Ilahisi', 'çalan parçanın adı ulaştı'); await dokun('Yayını Durdur'); await bul('Yayını Başlat').waitFor({ timeout: 40000 }); await g.setViewportSize({ width: 750, height: 342 }); await g.waitForTimeout(1200); await foto('yatay');
} catch (e) { F = 1; console.log('KALDI', e.message.slice(0, 400)); await foto('SON').catch(() => {}); }
await b.close(); console.log('SONUC iphone', F); process.exit(F);
