import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { coz, yer } from '../src/user/takip.ts';
const J = (f: string) => JSON.parse(readFileSync(f, 'utf8')); const K = J('assets/kuran.json') as { v: string[] }[];
test('her okuyucuda her ayetin zamanı var ve sıralı', () => { for (const f of readdirSync('assets/takip')) { const d = J('assets/takip/' + f) as string[]; assert.equal(d.length, 114); let kel = 0; d.forEach((t, s) => { const z = coz(t); assert.equal(z.bas.length, K[s].v.length, `${f} ${s + 1}`); z.bas.forEach((b, i) => { if (i) assert.ok(b > z.bas[i - 1], `${f} ${s + 1}:${i + 1}`); const w = z.kelime[i]; if (w) { kel++; assert.equal(w.length, K[s].v[i].split(' ').length, `${f} ${s + 1}:${i + 1}`); assert.equal(w[0], b); w.forEach((x, j) => j && assert.ok(x > w[j - 1])); } }); }); console.log(f, 'kelime takibi', kel); } });
test('okunan ayet ve kelime bulunur', () => { const z = coz('0.0a0a;1e.;p'); assert.deepEqual(z.bas, [0, 500, 750]); assert.deepEqual(z.kelime, [[0, 100, 200], [500], null]); assert.deepEqual(yer(z, 150), { a: 1, k: 1 }); assert.deepEqual(yer(z, 499), { a: 1, k: 2 }); assert.deepEqual(yer(z, 520), { a: 2, k: 0 }); assert.deepEqual(yer(z, 9000), { a: 3, k: -1 }); assert.deepEqual(yer(coz('a;1'), 50), { a: 0, k: -1 }); });
test('mealin her ayeti var', () => { const m = J('assets/meal.json') as { v: string[][] }; assert.equal(m.v.length, 114); m.v.forEach((s, i) => { assert.equal(s.length, K[i].v.length); s.forEach((x) => assert.ok(x.trim().length > 0)); }); });
