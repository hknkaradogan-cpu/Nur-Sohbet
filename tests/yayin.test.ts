import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { AdtsSegmenter } from '../src/shared/adts.ts';
import { cursor, trackTitle, youtubeId } from '../src/shared/queue.ts';

const ff = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();
test('canlı yayın parçaları kesintisiz birleşir', { skip: !ff }, () => {
  const d = mkdtempSync(tmpdir() + '/nur-');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100:duration=30', '-ac', '1', '-c:a', 'aac', '-b:a', '48k', '-f', 'adts', d + '/a.aac']);
  const src = new Uint8Array(readFileSync(d + '/a.aac'));
  const s = new AdtsSegmenter(4000); const segs = [];
  for (let p = 0, n = 1; p < src.length; p += n, n = (n * 7 + 311) % 5000 + 1) segs.push(...s.push(src.slice(p, p + n))); // düzensiz okuma
  const last = s.flush(); if (last) segs.push(last);
  const list = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-TARGETDURATION:5', '#EXT-X-MEDIA-SEQUENCE:0'];
  segs.forEach((x, i) => { writeFileSync(`${d}/${i}.aac`, x.data); list.push(`#EXTINF:${(x.ms / 1000).toFixed(3)},`, `${i}.aac`); });
  writeFileSync(d + '/l.m3u8', list.concat('#EXT-X-ENDLIST').join('\n') + '\n');
  assert.equal(segs.length, 8);
  assert.ok(segs.slice(0, -1).every((x) => x.ms >= 4000 && x.ms < 4050));
  const pcm = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', d + '/l.m3u8', '-f', 's16le', '-'], { maxBuffer: 1e8 });
  const v = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length / 2);
  assert.ok(Math.abs(v.length / 44100 - 30) < 0.1, 'süre korunur');
  let gap = 0, worst = 0; // 440 Hz tonda 5 ms üstü sessizlik, kopukluk demektir
  for (let i = 4410; i < v.length - 8820; i++) { gap = Math.abs(v[i]) < 50 ? gap + 1 : 0; worst = Math.max(worst, gap); }
  assert.ok(worst < 220, 'kopukluk yok');
});
const Q = [10, 20, 30].map((s, i) => ({ k: 'k' + i, id: '' + i, title: 't' + i, artist: null, path: 'p', ms: s * 1000 }));
const at = '2026-12-23T10:00:00.000Z', T = Date.parse(at);
test('sıra konumu', () => {
  const s = { queue: Q, queue_at: at, queue_loop: false, paused_at: null };
  assert.deepEqual([cursor(s, T)!.index, cursor(s, T + 10000)!.index, cursor(s, T + 35000)!.offsetMs], [0, 1, 5000]);
  assert.equal(cursor(s, T + 60000), null);
  const c = cursor({ ...s, queue_loop: true }, T + 75000)!; assert.deepEqual([c.index, c.offsetMs], [1, 5000]);
  assert.equal(cursor({ ...s, paused_at: '2026-12-23T10:00:05.000Z' }, T + 99999)!.offsetMs, 5000);
});
test('youtube bağlantıları ve dosya adları', () => {
  for (const u of ['https://youtu.be/dQw4w9WgXcQ?si=x', 'https://www.youtube.com/watch?app=m&v=dQw4w9WgXcQ&t=3', 'https://youtube.com/shorts/dQw4w9WgXcQ', 'https://m.youtube.com/live/dQw4w9WgXcQ', 'dQw4w9WgXcQ']) assert.equal(youtubeId(u), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://ornek.com/abc'), null);
  assert.equal(trackTitle('03 - Tala_al_Bedru.mp3'), 'Tala al Bedru');
});
