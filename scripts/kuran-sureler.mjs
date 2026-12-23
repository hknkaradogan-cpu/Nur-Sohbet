// mp3quran.net'teki tilavetlerin gerçek sürelerini ölçer -> supabase/kuran-sureleri.json
import { writeFileSync } from 'node:fs';
const R = { 'mishary-alafasy/r1': 'Mişari Raşid el-Afâsî', 'abdulbasit-abdulsamad/r3': 'Abdülbâsıt Abdüssamed', 'mahmoud-husary/r1': 'Mahmûd Halîl el-Husarî', 'muhammad-minshawi/r1': 'Muhammed Sıddîk el-Minşâvî', 'abdulrahman-sudais/r1': 'Abdurrahman es-Sudeys', 'maher-muaiqly/r1': 'Mâhir el-Muaykılî', 'saad-ghamdi/r1': 'Saad el-Gâmidî' };
const jobs = Object.keys(R).flatMap((r) => Array.from({ length: 114 }, (_, i) => ({ r, s: i + 1 }))); const out = []; const bad = [];
const BR1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], BR2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
/** Dosyanın yalnız başını okur: Xing/Info başlığı varsa kare sayısından, yoksa sabit bit hızından süreyi bulur. */
export function sure(b, toplam) {
  let p = 0; if (b.toString('latin1', 0, 3) === 'ID3') p = 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127)); const ses = toplam - p; if (p > b.length - 200) return { oku: p + 4096 };
  for (; p < b.length - 200; p++) { if (b[p] !== 0xff || (b[p + 1] & 0xe6) !== 0xe2) continue; const v = (b[p + 1] >> 3) & 3, br = b[p + 2] >> 4, sr = (b[p + 2] >> 2) & 3; if (v === 1 || br === 0 || br === 15 || sr === 3) continue;
    const m1 = v === 3, kbps = (m1 ? BR1 : BR2)[br], hz = [44100, 48000, 32000][sr] / (m1 ? 1 : v === 2 ? 2 : 4), spf = m1 ? 1152 : 576, len = Math.floor((spf / 8 * kbps * 1000) / hz) + ((b[p + 2] >> 1) & 1); if (b[p + len] !== 0xff) continue;
    const mono = b[p + 3] >> 6 === 3, x = p + 4 + (m1 ? (mono ? 17 : 32) : (mono ? 9 : 17)), tag = b.toString('latin1', x, x + 4);
    if ((tag === 'Xing' || tag === 'Info') && b[x + 7] & 1) return { ms: Math.round(b.readUInt32BE(x + 8) * spf / hz * 1000), kbps };
    return { ms: Math.round(ses * 8 / kbps), kbps }; } return {}; }
async function one({ r, s }) { const u = `https://cdn.mp3quran.net/audio/${r}/${String(s).padStart(3, '0')}.mp3`; let n = 65536;
  for (let k = 0; k < 5; k++) { try { const x = await fetch(u, { headers: { Range: `bytes=0-${n - 1}` }, signal: AbortSignal.timeout(25000) }); if (x.status !== 206) throw new Error('durum ' + x.status); const toplam = Number(x.headers.get('content-range').split('/')[1]); const d = sure(Buffer.from(await x.arrayBuffer()), toplam); if (d.oku) { n = d.oku + 65536; continue; } if (d.ms > 2000) { out.push([r, s, d.ms, d.kbps]); return; } throw new Error('çözülemedi'); } catch (e) { if (k === 4) bad.push(u + ' ' + e.message); await new Promise((q) => setTimeout(q, 800 * (k + 1))); } } }
if (!process.env.SINA) { await Promise.all(Array.from({ length: 8 }, async () => { while (jobs.length) await one(jobs.shift()); }));
out.sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1]); writeFileSync('supabase/kuran-sureleri.json', JSON.stringify({ okuyanlar: R, sureler: out }) + '\n'); console.log(out.length, 'tamam', bad.length, 'eksik', bad.slice(0, 9)); if (out.length < 700) process.exit(1); }
