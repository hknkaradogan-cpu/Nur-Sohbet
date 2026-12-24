// Tarayıcıdaki dinleyici: gerçek sayfada yayını açar, sesin yayıncıdan kaç milisaniye sonra duyulduğunu ölçer.
// Önce canlı hattan, sonra hat kapatılınca eski yoldan (HLS), sonra hat yeniden açılınca. Kullanım: node scripts/web-dinle.mjs
import { execFileSync, spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import pp from 'puppeteer-core';
const dir = path.resolve('dist-user'), port = 8184, P = 8, K = path.resolve('kanit'); mkdirSync(K, { recursive: true });
const TUR = { '.js': 'text/javascript', '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.json': 'application/json', '.mp3': 'audio/mpeg' };
http.createServer((q, r) => { let f = path.join(dir, decodeURIComponent(q.url.split('?')[0])); if (!existsSync(f) || statSync(f).isDirectory()) f = path.join(dir, 'index.html'); r.writeHead(200, { 'content-type': TUR[path.extname(f)] ?? 'application/octet-stream' }); createReadStream(f).pipe(r); }).listen(port);
const sql = (x) => execFileSync('psql', [process.env.DB_URL, '-Atc', x]).toString().trim(), hat = (x) => console.log(execFileSync('bash', ['scripts/hat.sh', x], { stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim());
let F = 0; const de = (x, m) => { console.log(x ? 'GECTI' : 'KALDI', m); if (!x) F = 1; }; const B = (x) => new Promise((r) => setTimeout(r, x));
sql("update radio_streams set status='ended', ended_at=now() where status<>'ended' and not is_auto"); sql("update app_settings set value='{\"dilim\":1000,\"hat\":\"ws://127.0.0.1:8787\",\"liste\":\"/rest/v1/rpc/radyo.m3u8?kanal={kanal}&sistem={sistem}&apikey={anahtar}\"}' where key='canli'");
const y = spawn('node', ['--experimental-strip-types', 'scripts/e2e.ts', 'hatcanli', '230', String(P)], { stdio: 'inherit' }); await B(9000);
const b = await pp.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: !process.env.DISPLAY, ignoreDefaultArgs: ['--mute-audio'], args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--window-size=1400,900'] });
const g = await b.newPage(); await g.setViewport({ width: 1366, height: 768 }); g.on('pageerror', (e) => { console.log('SAYFA HATASI', e.message.slice(0, 300)); F = 1; });
let liste = 0; g.on('request', (r) => { if (/\/radyo(\/|\.m3u8)/.test(r.url())) liste++; });
await g.evaluateOnNewDocument(() => { // sayfanın gerçekten çaldığı sesin başladığı anlar
  window.__ses = []; const eski = AudioNode.prototype.connect; const izle = (n) => { const a = n.context.createAnalyser(); a.fftSize = 512; eski.call(n, a); const d = new Float32Array(512); let ses = false, sus = performance.now(); setInterval(() => { a.getFloatTimeDomainData(d); let u = 0; for (const x of d) u = Math.max(u, Math.abs(x)); const s = performance.now(); if (u > 0.05) { if (!ses && s - sus > 400) window.__ses.push(Date.now()); ses = true; } else if (u < 0.004) { if (ses) sus = s; ses = false; } }, 5); };
  AudioNode.prototype.connect = function (h, ...r) { if (h instanceof AudioDestinationNode && !this.__i) { this.__i = 1; izle(this); } return eski.call(this, h, ...r); };
  const cal = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { if (!this.__i) { this.__i = 1; this.addEventListener('playing', () => { try { const c = new AudioContext(); izle(c.createMediaStreamSource(this.captureStream())); } catch { /* henüz ses yok */ } }); } return cal.call(this); };
});
const yer = (t) => g.evaluate((t) => { const e = [...document.querySelectorAll('[aria-label],[role=button],[role=tab],input,div[dir]')].filter((e) => e.offsetParent !== null && (e.getAttribute('aria-label') === t || e.getAttribute('placeholder') === t || e.textContent === t)).pop(); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(); return b.width ? [b.x + b.width / 2, b.y + b.height / 2] : null; }, t);
const gor = async (t, ms = 40000) => { const s = Date.now(); while (!await yer(t)) { if (Date.now() - s > ms) throw new Error('görünmedi: ' + t); await B(200); } }; const dokun = async (t, ms) => { await gor(t, ms); await B(300); const p = await yer(t); await g.mouse.click(p[0], p[1]); await B(450); };
/** Son `sn` saniyede duyulan seslerin gecikmesi. */
const olc = async (ad, sn, enCok) => { const an = JSON.parse(readFileSync('/tmp/hat-an.json', 'utf8')), esik = Date.now() - sn * 1000; const l = (await g.evaluate(() => window.__ses)).filter((t) => t > esik).map((t) => t - (an.filter((x) => x < t).pop() ?? 0)).sort((x, z) => x - z); const o = l[l.length >> 1]; de(l.length >= sn / P - 2 && o < enCok, `${ad}: gecikme orta ${o} ms, en az ${l[0]}, en çok ${l[l.length - 1]} (${l.length} ölçüm)`); };
try {
  await g.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' }); for (let i = 0; i < 20 && !await yer('Şifremi unuttum'); i++) { await dokun('Zaten üyeyim, giriş yap', 60000); await B(1500); } await dokun('E-posta'); await g.keyboard.type('ali@test.dev'); await dokun('Şifre'); await g.keyboard.type(process.env.TEST_PW); await dokun('Giriş yap');
  await dokun('Radyo'); await dokun('Radyoyu çal'); await gor('Yayıncının mikrofonu açık', 30000); await B(42000); await olc('canlı hat', 34, 1200); de(liste === 0, `hat açıkken eski yola istek yok (${liste})`); await g.screenshot({ path: `${K}/dinleyici-hat.png` });
  hat('kapa'); liste = 0; await B(52000); await olc('eski yol (HLS)', 34, 5500); de(liste >= 15, `hat kapanınca eski yola geçti (${liste} istek)`);
  hat('ac'); await B(80000); await olc('hat yeniden açıldı', 34, 1200);
} catch (e) { F = 1; console.log('KALDI', e.message); await g.screenshot({ path: `${K}/dinleyici-SON.png` }).catch(() => {}); }
y.kill(); await b.close(); hat('ac'); console.log('SONUC dinleyici', F); process.exit(F);
