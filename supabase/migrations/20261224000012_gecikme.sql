-- 1.5.2: gecikme. Yayın parçasının süresi ve canlı hattın adresi sunucudan yönetilir; uygulama güncellemeden değiştirilebilir.
insert into public.app_settings(key, value) values ('canli', '{"dilim":1000,"hat":null}') on conflict (key) do nothing;

-- Canlı hat (sunucu/canli) yayıncıyı buradan doğrular: bu yayın açık mı ve soran kişi orada yayın yapabilir mi?
create function public.yayin_izni(p_stream uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (select 1 from public.radio_streams s where s.id = p_stream and s.status = 'live' and s.mode = 'mic' and private.can_air(s.channel_id)) $$;
grant execute on function public.yayin_izni(uuid) to authenticated;

-- Listede en az altı parça ve son 16 saniye bulunur. Oynatıcı canlı ucun üç parça gerisinden başlar: bir saniyelik parçayla üç saniye.
create or replace function public.radio_playlist(p_slug text) returns text language sql stable security definer set search_path = '' as $$
  with s as (select st.id, st.started_at from public.radio_streams st join public.radio_channels c on c.id=st.channel_id where c.slug=p_slug and c.is_active and st.status='live' and st.mode='mic'),
  g as (select * from (select x.*, row_number() over (order by x.seq desc) rn, sum(x.ms) over (order by x.seq desc) top
      from (select y.* from public.radio_segments y join s on s.id=y.stream_id order by y.seq desc limit 24) x) z where rn <= 6 or top <= 16000),
  l as (select g.*, lag(disc) over (order by seq) pd from g)
  select case
    when count(*) >= 2 and max(created_at) > now() - interval '60 seconds' then
      E'#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:'||greatest(1, round(max(ms)/1000.0))::int||E'\n#EXT-X-MEDIA-SEQUENCE:'||min(seq)||E'\n#EXT-X-DISCONTINUITY-SEQUENCE:'||min(disc)||E'\n'||
      string_agg(case when pd is not null and pd<>disc then E'#EXT-X-DISCONTINUITY\n' else '' end||'#EXTINF:'||to_char(ms/1000.0,'FM990.000')||E',\n{BASE}/'||stream_id||'/'||seq||E'.aac\n', '' order by seq)
    when count(*) < 2 and exists (select 1 from s where started_at > now() - interval '60 seconds') then null
    when not exists (select 1 from public.radio_channels c where c.slug=p_slug) then null
    else E'#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:4\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-ENDLIST\n' end from l $$;

create or replace function public.radio_now(p_extra uuid default null, p_full uuid default null) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', extract(epoch from clock_timestamp())*1000, 'canli', (select value from public.app_settings where key='canli'), 'channels', coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,'slug',c.slug,'code',c.code,'name',c.name,'description',c.description,'logo_url',c.logo_url,'listeners',private.listeners(c.id),
    'owner_id',c.owner_id,'owner_name',p.display_name,'fallback_url',c.fallback_url,'fallback_title',c.fallback_title,'auto_category',c.auto_category,
    'followed', exists(select 1 from public.channel_follows f where f.channel_id=c.id and f.user_id=auth.uid()),
    'stream', private.stream_json(private.live_stream(c.id), c.id = p_full)) order by c.owner_id is not null, c.sort, c.name), '[]'))
  from public.radio_channels c left join public.profiles p on p.id=c.owner_id
  where c.is_active and (c.owner_id is null or c.id = p_extra) $$;

-- Ses listesinin ikinci adresi: /rest/v1/rpc/radyo.m3u8?kanal=<kanal>&sistem=<android|web>. Dinleyiciler listeyi saniyede bir sorar; buradan sorulunca
-- sunucunun aylık işlev çağrısı sınırı harcanmaz. Oynatıcılar türü adresin ".m3u8" sonundan tanır.
do $$ begin create domain public."*/*" as bytea; exception when duplicate_object then null; end $$;
-- apikey: ağ geçidi anahtarı adresten ayıklamazsa işlev yine bulunsun diye; değeri kullanılmaz
create function public."radyo.m3u8"(kanal text, sistem text default null, apikey text default null) returns public."*/*" language plpgsql stable security definer set search_path = '' as $$
declare t text := public.radio_playlist(kanal); begin
  perform set_config('response.headers', '[{"Content-Type":"application/vnd.apple.mpegurl"},{"Cache-Control":"no-store"}]', true);
  if t is null then perform set_config('response.status', '404', true); end if;
  -- Android oynatıcısı bu satırla canlı ucun üç değil iki saniye gerisinden başlar; ses takılırsa kendisi daha geriden sürer
  if sistem = 'android' then t := replace(t, E'\n#EXT-X-MEDIA-SEQUENCE:', E'\n#EXT-X-SERVER-CONTROL:HOLD-BACK=2.0\n#EXT-X-MEDIA-SEQUENCE:'); end if;
  return convert_to(coalesce(replace(t, '{BASE}', '/storage/v1/object/public/radio-live'), 'Yayın yok'), 'UTF8');
end $$;
grant execute on function public."radyo.m3u8"(text, text, text) to anon, authenticated;
