// Yerel Supabase'e karşı uçtan uca sınama: üyelik, yetki, depolama, canlı mikrofon yayını (HLS), DJ, sohbet, dua.
// kurulum: hesapları hazırlar | sunucu: tüm sunucu akışı | muzik: telefon sınaması için sürekli müzik yayını açar | ses: çalma listesini çözüp ses üretildiğini doğrular
import { createClient } from '@supabase/supabase-js';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { AdtsSegmenter } from '../src/shared/adts.ts';
const URL_ = process.env.API_URL!, KEY = process.env.ANON_KEY!, PW = process.env.TEST_PW!;
const mk = () => createClient(URL_, KEY, { auth: { persistSession: false } });
const ok = (m: string) => console.log('GECTI', m);
const must = async <T,>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> => { const { data, error } = await p; if (error) throw new Error(JSON.stringify(error)); return data; };
const fails = async (p: PromiseLike<{ error: { message: string } | null }>, m: string) => { const { error } = await p; assert.ok(error, 'engellenmeliydi: ' + m); ok(m); };
async function user(email: string, name: string) { const c = mk(); const r = await c.auth.signInWithPassword({ email, password: PW }); if (r.error) { const s = await c.auth.signUp({ email, password: PW, options: { data: { display_name: name } } }); if (s.error) throw s.error; assert.ok(s.data.session, 'yerel ortamda oturum açılmalı'); } return c; }
const decode = async (slug: string) => { const l = await fetch(`${URL_}/functions/v1/radyo/${slug}.m3u8`); assert.equal(l.status, 200, 'liste ' + l.status); const t = (await l.text()).replace(/http:\/\/[^/]+\/storage/g, URL_ + '/storage'); writeFileSync('/tmp/l.m3u8', t + '#EXT-X-ENDLIST\n');
  const picky = execFileSync('ffmpeg', ['-hide_banner', '-h', 'demuxer=hls']).includes('extension_picky') ? ['-extension_picky', '0'] : [];
  const pcm = execFileSync('ffmpeg', ['-loglevel', 'error', '-protocol_whitelist', 'file,http,https,tcp,tls', '-allowed_extensions', 'ALL', ...picky, '-i', '/tmp/l.m3u8', '-f', 's16le', '-ac', '1', '-ar', '44100', '-'], { maxBuffer: 2e8 }); return { sec: pcm.length / 88200, list: t, pcm }; };
const patron = await user('patron@test.dev', 'Patron'), ali = await user('ali@test.dev', 'Ali'), cmd = process.argv[2];
const { channels } = await must(mk().rpc('radio_now')) as { channels: { id: string; slug: string }[] }; const nur = channels.find((x) => x.slug === 'nur-fm')!.id;
const mp3 = async (n: number, name: string) => { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `sine=frequency=${300 + n * 100}:duration=${n}`, '-b:a', '64k', '/tmp/x.mp3']); const uid = (await patron.auth.getUser()).data.user!.id; const path = `${uid}/${Date.now()}-${n}.mp3`; await must(patron.storage.from('radio-library').upload(path, readFileSync('/tmp/x.mp3'), { contentType: 'audio/mpeg' })); return (await must(patron.from('radio_tracks').insert({ title: name, path, duration_ms: n * 1000, rights_confirmed: true, uploaded_by: uid }).select('id').single()) as { id: string }).id; };
if (cmd === 'sunucu') {
  assert.equal((await must(patron.rpc('staff_me')) as { rank: number }).rank, 4); ok('tanımlı e-posta baş yönetici');
  assert.equal((await must(ali.rpc('staff_me')) as { rank: number }).rank, 0); ok('normal üye yetkisiz');
  await fails(ali.rpc('stream_start', { p_channel: nur, p_title: 'Korsan' }), 'üye yayın açamaz');
  await fails(ali.storage.from('radio-library').upload('x/y.mp3', new Blob(['a']), { contentType: 'audio/mpeg' }), 'üye arşive dosya koyamaz');
  await fails(mk().from('dua_requests').select('*'), 'misafir dua isteklerini okuyamaz');
  const got: string[] = []; const ch = mk().channel('t').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'radio_messages' }, (p) => got.push((p.new as { body: string }).body)); await new Promise<void>((r) => ch.subscribe((s) => s === 'SUBSCRIBED' && r())); await new Promise((r) => setTimeout(r, 3000));
  await must(ali.rpc('radio_send', { p_channel: nur, p_body: 'Selamün aleyküm' })); for (let i = 0; i < 40 && !got.length; i++) await new Promise((r) => setTimeout(r, 250)); assert.deepEqual(got, ['Selamün aleyküm']); ok('mesaj misafire gerçek zamanlı ulaştı');
  const id = await must(ali.rpc('dua_submit', { p_body: 'Annem için dua', p_category: 'ailem', p_anonymous: true, p_admins_only: true, p_on_air: true })) as string; const d = await must(patron.rpc('staff_duas')) as { author_name: string }[]; assert.equal(d[0].author_name, 'Anonim'); await must(patron.rpc('staff_dua_action', { p_id: id, p_action: 'read', p_channel: 'NUR FM' })); assert.equal((await must(ali.from('notifications').select('title')) as unknown[]).length, 1); ok('gizli dua isimsiz ulaştı, okundu, bildirim gitti');
  const s = await must(patron.rpc('stream_start', { p_channel: nur, p_title: 'Deneme' })) as string; execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100:duration=26', '-ac', '1', '-c:a', 'aac', '-b:a', '48k', '-f', 'adts', '/tmp/a.aac']);
  let n = 0; for (const x of new AdtsSegmenter().push(new Uint8Array(readFileSync('/tmp/a.aac')))) { await must(patron.storage.from('radio-live').upload(`${s}/${n}.aac`, x.data, { contentType: 'audio/aac' })); await must(patron.rpc('push_segment', { p_stream: s, p_seq: n++, p_ms: x.ms, p_disc: 0 })); }
  await new Promise((r) => setTimeout(r, 1200)); const o = await decode('nur-fm'); assert.ok(Math.abs(o.sec - 24.1) < 0.4, 'süre ' + o.sec); ok(`canlı yayın dinleyici adresinden çözüldü: ${o.sec.toFixed(1)} sn ses`);
  await fails(ali.storage.from('radio-live').upload(`${s}/99.aac`, new Blob(['a']), { contentType: 'audio/aac' }), 'üye canlı yayına ses sokamaz');
  const t = await mp3(9, 'Dokuz'); await must(patron.rpc('dj_add', { p_stream: s, p_track: t, p_action: 'now' })); const st = await must(mk().from('radio_streams').select('mode,queue').eq('id', s).single()) as { mode: string; queue: { path: string }[] }; assert.equal(st.mode, 'music'); assert.equal((await fetch(`${URL_}/storage/v1/object/public/radio-library/${st.queue[0].path}`)).status, 200); ok('DJ parçası yayında ve dinleyiciye açık'); await must(patron.rpc('stream_end', { p_stream: s }));
  const yukle = (ad: string) => ali.storage.from('radio-library').upload(ad, readFileSync('/tmp/x.mp3'), { contentType: 'audio/mpeg' }); const aid = (await ali.auth.getUser()).data.user!.id;
  await fails(yukle(`${aid}/once.mp3`), 'kanalı olmayan üye dosya yükleyemez'); const kid = await must(ali.rpc('kanal_kaydet', { p_name: 'Ali Kanalı' })) as string; await must(yukle(`${aid}/bir.mp3`)); ok('kanal kuran üye MP3 yükledi');
  const tr = await must(ali.from('radio_tracks').insert({ title: 'Ali ilahi', path: `${aid}/bir.mp3`, duration_ms: 9000, rights_confirmed: true, uploaded_by: aid }).select('id').single()) as { id: string }; const ks = await must(ali.rpc('stream_start', { p_channel: kid, p_title: 'Ali yayında', p_mode: 'music' })) as string; await must(ali.rpc('dj_add', { p_stream: ks, p_track: tr.id, p_action: 'add' }));
  const ka = await must(mk().rpc('kanallar')) as { live: boolean; name: string }[]; assert.ok(ka[0].live && ka[0].name === 'Ali Kanalı'); ok('misafir üye kanalını yayında görüyor'); await must(ali.rpc('kanal_sil')); assert.equal((await must(mk().rpc('kanallar')) as unknown[]).length, 0); ok('kanal silindi');
} else if (cmd === 'muzik') { const a = await mp3(20, 'Deneme İlahisi'), b = await mp3(25, 'İkinci İlahi'); const s = await must(patron.rpc('stream_start', { p_channel: nur, p_title: 'DJ Yayını', p_mode: 'music' })); await must(patron.rpc('dj_play', { p_stream: s, p_tracks: [a, b], p_loop: true })); ok('müzik yayını açık');
} else if (cmd === 'yeniuye') { const z = await user('zeynep@test.dev', 'Zeynep'); await must(z.rpc('staff_me')); ok('yeni üye kaydoldu');
} else if (cmd === 'ses') { const slug = process.argv[3] ?? 'nur-fm'; const o = await decode(slug); assert.ok(o.sec > 12, 'telefondan yeterli ses gelmedi: ' + o.sec); ok(`${slug}: telefon mikrofonundan ${o.sec.toFixed(1)} sn ses yayınlandı`); }
process.exit(0);
