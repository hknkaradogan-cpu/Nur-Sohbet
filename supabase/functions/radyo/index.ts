// Canlı mikrofon yayını için HLS listesi: GET /radyo/<kanal>.m3u8  (herkese açık radyo, yalnızca okur)
const URL_ = Deno.env.get('SUPABASE_URL')!;
const KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const PUBLIC = (Deno.env.get('PUBLIC_URL') ?? URL_) + '/storage/v1/object/public/radio-live';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS' };
const cache = new Map<string, { at: number; text: string | null }>();

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const m = new URL(req.url).pathname.match(/\/([a-z0-9-]{2,40})\.m3u8$/);
  if (!m || (req.method !== 'GET' && req.method !== 'HEAD')) return new Response('Bulunamadı', { status: 404, headers: CORS });
  const slug = m[1];
  let hit = cache.get(slug);
  if (!hit || Date.now() - hit.at > 1000) {
    const r = await fetch(`${URL_}/rest/v1/rpc/radio_playlist`, {
      method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_slug: slug }),
    });
    if (!r.ok) return new Response('Geçici hata', { status: 503, headers: CORS });
    hit = { at: Date.now(), text: (await r.json()) as string | null };
    if (cache.size > 200) cache.clear();
    cache.set(slug, hit);
  }
  if (!hit.text) return new Response('Yayın yok', { status: 404, headers: { ...CORS, 'Cache-Control': 'no-store' } });
  return new Response(req.method === 'HEAD' ? null : hit.text.replaceAll('{BASE}', PUBLIC), {
    headers: { ...CORS, 'Content-Type': 'application/vnd.apple.mpegurl', 'Cache-Control': 'no-store' },
  });
});
