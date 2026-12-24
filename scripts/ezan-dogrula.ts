// Telefona kurulan ezan alarmlarını (dumpsys alarm) uygulamanın gösterdiği vakitlerle karşılaştırır.
import { readFileSync } from 'node:fs';
import { dakikalar, yaz, type VakitK } from '../src/user/ezan/hesap.ts';
const yer = process.argv[2]; const c = (JSON.parse(readFileSync('assets/yer/TR.json', 'utf8')) as { c: [string, string, number, number][] }).c.find((x) => x[0] === yer)!;
const kurulu = new Set([...readFileSync(0, 'utf8').matchAll(/origWhen (\d+) whenElapsed -?\d+ com\.nursohbet\.app\}/g)].map((m) => Number(m[1]))); let ok = 0, n = 0; const simdi = Date.now(); const tr = new Date(simdi + 3 * 3600e3);
for (let i = 0; i < 3; i++) { const d = new Date(Date.UTC(tr.getUTCFullYear(), tr.getUTCMonth(), tr.getUTCDate() + i)); const r = dakikalar(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), c[2], c[3], 3, { yontem: 'DIYANET' }); for (const k of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as VakitK[]) { const t = d.getTime() - 3 * 3600e3 + Math.round(r[k]) * 60000; if (t < simdi + 60000) continue; n++; if (kurulu.has(t)) ok++; else console.log('EKSIK', i, k, yaz(r[k]), t); } }
console.log(`ezan alarmı: beklenen ${n}, kurulu ${ok}, telefondaki toplam ${kurulu.size}`); process.exit(n > 9 && ok === n ? 0 : 1);
