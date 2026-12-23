// mp3quran.net'teki tilavetlerin gerçek sürelerini ölçer -> supabase/kuran-sureleri.json
import { execFile } from 'node:child_process'; import { writeFileSync } from 'node:fs'; import { promisify } from 'node:util';
const run = promisify(execFile);
const R = { 'mishary-alafasy/r1': 'Mişari Raşid el-Afâsî', 'abdulbasit-abdulsamad/r3': 'Abdülbâsıt Abdüssamed', 'mahmoud-husary/r1': 'Mahmûd Halîl el-Husarî', 'muhammad-minshawi/r1': 'Muhammed Sıddîk el-Minşâvî', 'abdulrahman-sudais/r1': 'Abdurrahman es-Sudeys', 'maher-muaiqly/r1': 'Mâhir el-Muaykılî', 'saad-ghamdi/r1': 'Saad el-Gâmidî' };
const jobs = Object.keys(R).flatMap((r) => Array.from({ length: 114 }, (_, i) => ({ r, s: i + 1 }))); const out = []; const bad = [];
async function one({ r, s }) { const u = `https://cdn.mp3quran.net/audio/${r}/${String(s).padStart(3, '0')}.mp3`;
  for (let k = 0; k < 4; k++) { try { const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,bit_rate', '-of', 'csv=p=0', u], { timeout: 40000 }); const [d, b] = stdout.trim().split(',').map(Number); if (d > 2) { out.push([r, s, Math.round(d * 1000), b]); return; } } catch { /* tekrar */ } await new Promise((x) => setTimeout(x, 1500 * (k + 1))); } bad.push(u); }
await Promise.all(Array.from({ length: 5 }, async () => { while (jobs.length) await one(jobs.shift()); }));
out.sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1]); writeFileSync('supabase/kuran-sureleri.json', JSON.stringify({ okuyanlar: R, sureler: out }) + '\n'); console.log(out.length, 'tamam', bad.length, 'eksik', bad.slice(0, 9)); if (out.length < 700) process.exit(1);
