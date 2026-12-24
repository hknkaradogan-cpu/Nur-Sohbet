import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
// Tarayıcıdaki mikserin çekirdeği (public/ses/mikser.js), telefondakiyle aynı ölçülerle: %90 -> %20, geri dönüş, mikrofon kapalıyken sızıntı yok.
const { Karistirici, BLOK } = await import('data:text/javascript,' + encodeURIComponent(readFileSync('public/ses/mikser.js', 'utf8')));
for (const SR of [44100, 48000]) test(`web mikseri ${SR} Hz`, () => {
  const k = new Karistirici(SR); k.baslat(); const mus = new Float32Array(BLOK * 2), ses = new Float32Array(BLOK), bos = new Float32Array(BLOK), c = new Float32Array(BLOK * 2); const an: number[] = [], disi: number[] = []; let n = 0;
  for (let b = 0; b < 20 * SR / BLOK; b++) { const t = b * BLOK / SR, acik = t > 3 && t < 14, konusma = t > 5 && t < 9 || t > 15; if (acik !== k.konus) { k.konus = acik; if (acik) k.mikSifirla(); }
    for (let i = 0; i < BLOK; i++, n++) { mus[i * 2] = mus[i * 2 + 1] = .4 * Math.sin(2 * Math.PI * 440 * n / SR); ses[i] = konusma ? .15 * Math.sin(2 * Math.PI * 700 * n / SR) * (.6 + .4 * Math.sin(2 * Math.PI * 5 * n / SR)) : 0; }
    k.isle(mus, true, ses, acik, bos, bos, null, c); an.push(k.anlik); disi.push(k.mikrofon.tepe); k.mikrofon.tepe = 0; }
  const x = (t: number) => Math.floor(t * SR / BLOK); assert.ok(an.slice(0, x(4.9)).every((v) => Math.abs(v - 90) < .5), 'konuşma yokken %90'); assert.ok(an.slice(x(5.35), x(9)).every((v) => Math.abs(v - 20) < .6), 'konuşurken %20'); assert.ok(an.slice(x(11.2)).every((v) => Math.abs(v - 90) < .5), 'susunca %90'); assert.ok(Math.min(...an) > 19, 'müzik hiç susmadı'); assert.ok(disi.slice(x(14.4)).every((v) => v === 0), 'mikrofon kapalıyken sesi yayına gitmez');
});
