-- Yayın bitince, molada, müzik listesine dönünce ya da yayıncının telefonu bir dakikadır ses göndermeyince
-- dinleyici telefonları ses listesini birkaç saniyede bir sormaya devam ediyordu (pil ve internet boşa gidiyordu).
-- Artık "bitti" işaretli boş liste döner: oynatıcı elindeki sesi bitirir ve sormayı bırakır.
-- Yayın yeni açıldıysa ve ilk ses parçaları yoldaysa eskisi gibi null döner; uygulama bir saniye sonra yeniden dener.
create or replace function public.radio_playlist(p_slug text) returns text language sql stable security definer set search_path = '' as $$
  with s as (select st.id, st.started_at from public.radio_streams st join public.radio_channels c on c.id=st.channel_id where c.slug=p_slug and c.is_active and st.status='live' and st.mode='mic'),
  g as (select * from (select x.* from public.radio_segments x join s on s.id=x.stream_id order by seq desc limit 8) y order by seq),
  l as (select g.*, lag(disc) over (order by seq) pd from g)
  select case
    when count(*) >= 2 and max(created_at) > now() - interval '60 seconds' then
      E'#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:'||ceil(max(ms)/1000.0)::int||E'\n#EXT-X-MEDIA-SEQUENCE:'||min(seq)||E'\n#EXT-X-DISCONTINUITY-SEQUENCE:'||min(disc)||E'\n'||
      string_agg(case when pd is not null and pd<>disc then E'#EXT-X-DISCONTINUITY\n' else '' end||'#EXTINF:'||to_char(ms/1000.0,'FM990.000')||E',\n{BASE}/'||stream_id||'/'||seq||E'.aac\n', '' order by seq)
    when count(*) < 2 and exists (select 1 from s where started_at > now() - interval '60 seconds') then null
    when not exists (select 1 from public.radio_channels c where c.slug=p_slug) then null
    else E'#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:4\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-ENDLIST\n' end from l $$;
