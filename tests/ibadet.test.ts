import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { camiCoz, gunEkle, gunKey, ozet, ramazan, say, sayi, zekat } from '../src/user/ezan/ibadet.ts';
const G = (s: string) => new Date(s + 'T12:00:00'); const U = (s: string) => Date.parse(s + 'T00:00:00Z');
const liste = (JSON.parse(readFileSync('assets/icerik.json', 'utf8')) as { gunler: [string, string, boolean][] }).gunler;
const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
const hicri = (t: number) => { const p = f.formatToParts(new Date(t)); const g = (x: string) => Number(p.find((a) => a.type === x)!.value.replace(/\D/g, '')); return { g: g('day'), a: g('month') }; };
test('namaz takibi: gün anahtarı, ay sonu ve özet', () => {
  assert.equal(gunKey(gunEkle(G('2026-12-31'), 1)), '2027-01-01'); assert.equal(say(31), 5); assert.equal(say(0b10101), 3); assert.equal(say(undefined), 0);
  const kil = { '2026-12-22': 31, '2026-12-23': 3, '2026-12-24': 1 };
  assert.deepEqual(ozet(kil, G('2026-12-21'), G('2026-12-24')), { n: 8, t: 15 }); assert.deepEqual(ozet(kil, G('2026-01-01'), G('2026-12-24')), { n: 8, t: 15 }); assert.deepEqual(ozet({}, G('2026-12-01'), G('2026-12-24')), { n: 0, t: 0 }); assert.deepEqual(ozet(kil, G('2026-12-24'), G('2026-12-24')), { n: 1, t: 5 });
});
test('Ramazan: Diyanet takvimi, Ramazan içi, bayram günü ve takvim bitince tahmin', () => {
  assert.deepEqual(ramazan(liste, U('2026-12-24'), hicri), { bas: U('2027-02-08'), bayram: U('2027-03-09'), gun: 0, resmi: true });
  assert.equal(ramazan(liste, U('2027-02-08'), hicri)!.gun, 1); assert.equal(ramazan(liste, U('2027-03-08'), hicri)!.gun, 29);
  const s = ramazan(liste, U('2027-03-09'), hicri)!; assert.equal(s.resmi, false); assert.equal(s.gun, 0); assert.ok(Math.abs(s.bas - U('2028-01-28')) <= 2 * 86400000, new Date(s.bas).toISOString()); const n = (s.bayram - s.bas) / 86400000; assert.ok(n === 29 || n === 30);
  const ic = ramazan([], U('2028-02-10'), hicri)!; assert.ok(ic.gun >= 12 && ic.gun <= 16, String(ic.gun));
});
test('zekât: nisap altı, nisap ve borç', () => {
  const v = { altin: 0, gumus: 0, nakit: 0, ticaret: 0, borc: 0, gAltin: 5000, gGumus: 60 };
  assert.equal(zekat({ ...v, altin: 80 }).zekat, 0); assert.equal(zekat({ ...v, altin: 100 }).zekat, 12500); assert.equal(zekat({ ...v, altin: 100, borc: 200000 }).zekat, 0); assert.equal(zekat({ ...v, nakit: 400900 }).zekat, 10022.5); assert.equal(zekat({ ...v, nakit: 1e6, gAltin: 0 }).zekat, 0);
});
test('sayı okuma', () => { for (const [a, b] of [['1.250,50', 1250.5], ['1250.5', 1250.5], ['1.250.000', 1250000], ['12,5', 12.5], ['', 0], ['abc', 0], ['3.500 TL', 3500]] as const) assert.equal(sayi(a), b, a); });
test('cami listesi uzaklığa göre sıralanır, aynı cami bir kez görünür', () => {
  const l = camiCoz({ elements: [{ lat: 41.02, lon: 29, tags: { name: 'Uzak' } }, { center: { lat: 41.001, lon: 29 }, tags: { name: 'Yakın' } }, { lat: 41.0011, lon: 29, tags: { name: 'Yakın' } }, { lat: 41.005, lon: 29 }, { tags: { name: 'Yersiz' } }] }, 41, 29);
  assert.deepEqual(l.map((x) => x.ad), ['Yakın', 'Cami ya da mescit', 'Uzak']); assert.ok(l[0].km < 0.2);
});
