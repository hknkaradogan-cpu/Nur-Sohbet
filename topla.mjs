// QuranEnc Türkçe meali ve mp3quran.net ayet zamanlarını toplar.
import { writeFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib';
const al = async (u) => { for (let k = 0; ; k++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'NurSohbet/1.0 (github.com/hknkaradogan-cpu/Nur-Sohbet)' } }); if (!r.ok) throw new Error('durum ' + r.status); return await r.json(); } catch (e) { if (k > 5) throw new Error(u + ' ' + e.message); await new Promise((q) => setTimeout(q, 1500 * (k + 1))); } } };
const havuz = async (isler, n, f) => { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < isler.length) { const j = i++; out[j] = await f(isler[j]); } })); return out; };
const yaz = (ad, x) => writeFileSync(`ham/${ad}.json.gz`, gzipSync(JSON.stringify(x), { level: 9 }));
const S = Array.from({ length: 114 }, (_, i) => i + 1);
const liste = await al('https://quranenc.com/api/v1/translations/list/tr'); console.log(JSON.stringify(liste).slice(0, 1500));
const meal = {}; for (const k of ['turkish_shahin']) { meal[k] = await havuz(S, 4, async (s) => (await al(`https://quranenc.com/api/v1/translation/sura/${k}/${s}`)).result.map((x) => [Number(x.sura), Number(x.aya), x.translation, x.footnotes ?? ''])); console.log(k, meal[k].flat().length, 'ayet'); }
yaz('meal', { liste, meal });
const reads = await al('https://www.mp3quran.net/api/v3/ayat_timing/reads'); const R = { 'mishary-alafasy/r1': 0, 'abdulbasit-abdulsamad/r3': 0, 'mahmoud-husary/r1': 0, 'muhammad-minshawi/r1': 0, 'abdulrahman-sudais/r1': 0, 'maher-muaiqly/r1': 0, 'saad-ghamdi/r1': 0 };
for (const k in R) { const r = reads.find((x) => x.folder_url.includes('/' + k + '/')); R[k] = r?.id ?? null; console.log(k, r?.id, r?.name, r?.rewaya, r?.soar_count); }
const zaman = {}; const eksik = [];
for (const k in R) if (R[k]) zaman[k] = await havuz(S, 6, async (s) => { try { return (await al(`https://www.mp3quran.net/api/v3/ayat_timing?surah=${s}&read=${R[k]}`)).map((x) => [x.ayah, x.start_time, x.end_time]); } catch (e) { eksik.push(`${k} ${s} ${e.message}`); return null; } });
yaz('zaman', { R, zaman }); console.log('eksik', eksik.length, eksik.slice(0, 10)); for (const k in zaman) console.log(k, zaman[k].filter(Boolean).length, 'sure', zaman[k].flat().filter(Boolean).length, 'satır', JSON.stringify(zaman[k][0]));
