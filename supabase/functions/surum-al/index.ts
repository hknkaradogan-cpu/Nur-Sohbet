import { createClient } from 'npm:@supabase/supabase-js@2';
// Yönetici uygulamasının sıradaki sürüm işini yapar. Ne indireceğini istekten değil, yalnızca veritabanındaki işten öğrenir; iş yoksa hiçbir şey yapmaz.
const cevap = (d: unknown, status = 200) => Response.json(d, { status, headers: { 'Cache-Control': 'no-store' } });
Deno.serve(async () => {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await db.rpc('surum_is_al');
  if (error) return cevap({ durum: 'hata' }, 500);
  const s = data?.[0]; if (!s) return cevap({ durum: 'iş yok' });
  try {
    const r = await fetch(s.url); if (!r.ok) throw new Error('indirme ' + r.status);
    const b = await r.arrayBuffer();
    const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
    if (h !== s.sha256) throw new Error('dosya özeti tutmuyor');
    const path = `yonetici-${s.code}.apk`;
    const u = await db.storage.from('staff-apps').upload(path, b, { contentType: 'application/vnd.android.package-archive', upsert: true }); if (u.error) throw u.error;
    const i = await db.from('staff_releases').upsert({ code: s.code, version: s.version, path, notes: s.notes }); if (i.error) throw i.error;
    await db.rpc('surum_is_bitir', { p_id: s.is_id, p_error: null });
    return cevap({ durum: 'tamam', surum: s.version });
  } catch (e) {
    const m = String((e as Error)?.message ?? e); await db.rpc('surum_is_bitir', { p_id: s.is_id, p_error: m });
    return cevap({ durum: 'hata', neden: m }, 500);
  }
});
