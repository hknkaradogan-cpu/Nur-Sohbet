-- 1.3.0: takip edilen kanal yayına başlayınca giden haber kanalı açar; takipçi sayısında sınır yok
create or replace function public.stream_start(p_channel uuid, p_title text, p_host text default null, p_description text default null, p_mode text default 'mic') returns uuid language plpgsql security definer set search_path = '' as $$
declare i uuid; c public.radio_channels; begin
  if not private.can_air(p_channel) then raise exception 'YETKI_YOK'; end if; select * into c from public.radio_channels where id=p_channel;
  if c.owner_id is not null and not exists (select 1 from public.radio_streams where channel_id=p_channel and started_at > now()-interval '2 hours') then
    insert into public.notifications(user_id,type,title,body,data) select f.user_id,'kanal',c.name||' yayında',trim(p_title),jsonb_build_object('kanal',c.id) from public.channel_follows f where f.channel_id=p_channel; end if;
  update public.radio_streams set status = 'ended', ended_at = now() where channel_id = p_channel and status <> 'ended';
  insert into public.radio_streams(channel_id, title, host, description, mode) values (p_channel, trim(p_title), nullif(trim(p_host),''), nullif(trim(p_description),''), p_mode) returning id into i;
  if c.owner_id is null then perform private.log('yayin_basladi', i::text, jsonb_build_object('title', p_title)); end if; return i; end $$;
