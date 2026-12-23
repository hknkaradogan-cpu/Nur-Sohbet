-- 1.1.0: üye sohbet kanalları, istek radyosu, 24 saat Kur'an yayını
alter table public.radio_channels add column owner_id uuid references public.profiles on delete cascade, add column code text unique,
  add column fallback_url text check (fallback_url is null or fallback_url like 'https://%'), add column fallback_title text, add column auto_category text;
create unique index one_channel_per_member on public.radio_channels (owner_id) where owner_id is not null;
alter table public.radio_streams add column is_auto boolean not null default false;
alter table public.radio_tracks add column shared boolean not null default false;
create index on public.radio_tracks (uploaded_by); create index on public.radio_tracks (category) where shared;
create table public.channel_follows (
  channel_id uuid references public.radio_channels on delete cascade, user_id uuid references public.profiles on delete cascade,
  created_at timestamptz not null default now(), primary key (channel_id, user_id));
create index on public.channel_follows (user_id);
alter table public.channel_follows enable row level security; revoke all on public.channel_follows from anon, authenticated;
update public.radio_channels set fallback_url='https://backup.qurango.net/radio/mix', fallback_title='Kesintisiz Kur''an tilaveti' where slug='kuran-radyo';
update public.radio_channels set auto_category='ilahi', description='İstek radyosu: ilahini seç, sıraya girsin' where slug='ilahi-radyo';

create or replace function private.owns(c uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and not private.banned() and exists (select 1 from public.radio_channels where id=c and owner_id=auth.uid() and is_active) $$;
create or replace function private.can_air(c uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.rank() >= 3 or (private.rank() = 2 and exists (select 1 from public.radio_moderators where channel_id = c and user_id = auth.uid())) or private.owns(c) $$;
create or replace function private.can_mod(c uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.rank() >= 3 or (private.rank() >= 1 and exists (select 1 from public.radio_moderators where channel_id = c and user_id = auth.uid())) or private.owns(c) $$;
-- Üye başına 50 MB ve 40 dosya; yalnızca açık kanalı olan üyeler yükleyebilir.
create function private.may_upload() returns boolean language sql stable security definer set search_path = '' as $$
  select private.rank() >= 2 or (not private.banned() and exists (select 1 from public.radio_channels where owner_id=auth.uid() and is_active)
    and (select count(*) < 40 and coalesce(sum((metadata->>'size')::bigint),0) < 52428800 from storage.objects where bucket_id='radio-library' and name like auth.uid()::text||'/%')) $$;

drop policy r on public.radio_channels;
create policy r on public.radio_channels for select to anon, authenticated using (is_active or owner_id=(select auth.uid()) or (select private.rank())>=3);
drop policy r on public.radio_tracks; drop policy i on public.radio_tracks; drop policy u on public.radio_tracks; drop policy d on public.radio_tracks;
create policy r on public.radio_tracks for select to authenticated using (shared or uploaded_by=(select auth.uid()) or (select private.rank())>=2);
create policy i on public.radio_tracks for insert to authenticated with check (uploaded_by=(select auth.uid()) and split_part(path,'/',1)=(select auth.uid())::text and ((select private.rank())>=2 or (not shared and exists (select 1 from public.radio_channels c where c.owner_id=(select auth.uid()) and c.is_active) and not (select private.banned()))));
create policy u on public.radio_tracks for update to authenticated using ((select private.rank())>=2 or uploaded_by=(select auth.uid())) with check ((select private.rank())>=2 or (uploaded_by=(select auth.uid()) and not shared));
create policy d on public.radio_tracks for delete to authenticated using ((select private.rank())>=3 or uploaded_by=(select auth.uid()));
grant update (shared) on public.radio_tracks to authenticated;
drop policy nur_lib_i on storage.objects; drop policy nur_lib_s on storage.objects; drop policy nur_lib_d on storage.objects;
create policy nur_lib_i on storage.objects for insert to authenticated with check (bucket_id='radio-library' and (storage.foldername(name))[1]=(select auth.uid())::text and (select private.may_upload()));
create policy nur_lib_s on storage.objects for select to authenticated using (bucket_id='radio-library' and ((select private.rank())>=2 or (storage.foldername(name))[1]=(select auth.uid())::text));
create policy nur_lib_d on storage.objects for delete to authenticated using (bucket_id='radio-library' and ((select private.rank())>=3 or (storage.foldername(name))[1]=(select auth.uid())::text));

create or replace function private.queue_items(t uuid[]) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('k', gen_random_uuid(), 'id', r.id, 'title', r.title, 'artist', r.artist, 'path', r.path, 'ms', r.duration_ms) order by u.n), '[]')
  from unnest(t) with ordinality u(id,n) join public.radio_tracks r on r.id = u.id and (r.shared or r.uploaded_by = auth.uid() or private.rank() >= 2) $$;
create or replace function private.stream_json(s public.radio_streams, p_full boolean) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q jsonb; a timestamptz; n int; begin
  if s.id is null then return null; end if;
  n := jsonb_array_length(s.queue);
  if p_full or n <= 12 then return to_jsonb(s) - 'last_segment_at'; end if;
  if s.queue_at is null then q := s.queue; a := null;
  else select z.q, z.at into q, a from private.queue_now(s) z; if s.paused_at is not null then a := a + (s.paused_at - now()); end if; end if;
  select coalesce(jsonb_agg(x order by o),'[]') into q from jsonb_array_elements(q) with ordinality z(x,o) where o <= 12;
  return (to_jsonb(s) - 'last_segment_at') || jsonb_build_object('queue', q, 'queue_at', a, 'queue_loop', false); end $$;
create function private.live_stream(c uuid) returns public.radio_streams language sql stable security definer set search_path = '' as $$
  select s from public.radio_streams s where s.channel_id=c and s.status<>'ended' and not (s.mode='mic' and s.status='live' and coalesce(s.last_segment_at, s.started_at) < now() - interval '90 seconds') limit 1 $$;
drop function public.radio_now();
create function public.radio_now(p_extra uuid default null, p_full uuid default null) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', extract(epoch from clock_timestamp())*1000, 'channels', coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,'slug',c.slug,'code',c.code,'name',c.name,'description',c.description,'logo_url',c.logo_url,'listeners',private.listeners(c.id),
    'owner_id',c.owner_id,'owner_name',p.display_name,'fallback_url',c.fallback_url,'fallback_title',c.fallback_title,'auto_category',c.auto_category,
    'followed', exists(select 1 from public.channel_follows f where f.channel_id=c.id and f.user_id=auth.uid()),
    'stream', private.stream_json(private.live_stream(c.id), c.id = p_full)) order by c.owner_id is not null, c.sort, c.name), '[]'))
  from public.radio_channels c left join public.profiles p on p.id=c.owner_id
  where c.is_active and (c.owner_id is null or c.id = p_extra) $$;

-- ÜYE KANALLARI
create function public.kanallar(p_search text default '') returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]') from (select c.id, c.slug, c.code, c.name, c.description, c.logo_url, c.owner_id, p.display_name owner_name, private.listeners(c.id) listeners,
      (private.live_stream(c.id)).id is not null live, (private.live_stream(c.id)).title title,
      (select count(*) from public.channel_follows f where f.channel_id=c.id) followers, exists(select 1 from public.channel_follows f where f.channel_id=c.id and f.user_id=auth.uid()) followed
    from public.radio_channels c join public.profiles p on p.id=c.owner_id
    where c.is_active and (coalesce(trim(p_search),'')='' or c.code=upper(trim(p_search)) or position(lower(trim(p_search)) in lower(c.name||' '||coalesce(c.description,'')||' '||p.display_name))>0)
    order by live desc, listeners desc, followers desc, c.created_at desc limit 100) x $$;
create function public.kanalim() returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(x) from (select c.id,c.slug,c.code,c.name,c.description,c.logo_url,c.is_active,(select count(*) from public.channel_follows f where f.channel_id=c.id) followers from public.radio_channels c where c.owner_id=auth.uid()) x $$;
create function public.kanal_kaydet(p_name text, p_description text default null, p_logo text default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare i uuid; k text; begin perform private.need_member(); p_name := trim(p_name);
  if lower(p_name) ~ '(nur ?fm|nur ?sohbet|y[oö]netici|resm[iî])' then raise exception 'AD_YASAK'; end if;
  if p_logo is not null and position('/storage/v1/object/public/avatars/'||auth.uid()||'/' in p_logo)=0 then raise exception 'GECERSIZ'; end if;
  update public.radio_channels set name=p_name, description=nullif(trim(p_description),''), logo_url=p_logo where owner_id=auth.uid() returning id into i;
  if i is null then loop k := upper(substr(md5(gen_random_uuid()::text),1,6)); exit when not exists (select 1 from public.radio_channels where code=k); end loop;
    insert into public.radio_channels(slug,code,name,description,logo_url,owner_id,sort) values ('k-'||lower(k),k,p_name,nullif(trim(p_description),''),p_logo,auth.uid(),1000) returning id into i; end if;
  return i; end $$;
create function public.kanal_sil() returns void language sql security definer set search_path = '' as $$ delete from public.radio_channels where owner_id=auth.uid() $$;
create function public.kanal_takip(p_channel uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin perform private.need_member(); delete from public.channel_follows where channel_id=p_channel and user_id=auth.uid(); if found then return false; end if;
  insert into public.channel_follows(channel_id,user_id) values (p_channel,auth.uid()); return true; end $$;
create function private.close_channel(c uuid) returns void language plpgsql security definer set search_path = '' as $$ begin
  update public.radio_channels set is_active=false where id=c and owner_id is not null;
  update public.radio_streams set status='ended', ended_at=now() where channel_id=c and status<>'ended'; end $$;
create function public.staff_kanal(p_channel uuid, p_active boolean) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.need_rank(3); if p_active then update public.radio_channels set is_active=true where id=p_channel and owner_id is not null; else perform private.close_channel(p_channel); end if;
  perform private.log(case when p_active then 'kanal_acildi' else 'kanal_kapatildi' end, p_channel::text); end $$;
create function public.staff_kanallar(p_search text default '') returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.need_rank(3); return (select coalesce(jsonb_agg(x),'[]') from (select c.id,c.name,c.code,c.description,c.logo_url,c.is_active,p.display_name owner_name,private.listeners(c.id) listeners,(private.live_stream(c.id)).title title
  from public.radio_channels c join public.profiles p on p.id=c.owner_id where coalesce(p_search,'')='' or position(lower(p_search) in lower(c.name||' '||p.display_name||' '||c.code))>0 order by title is null, c.created_at desc limit 100) x); end $$;

-- İSTEK RADYOSU: ortak arşivden kendi kendine çalar, dinleyicinin seçtiği parça öne alınır.
create function private.auto_start(c uuid) returns void language plpgsql security definer set search_path = '' as $$
declare k text; ids uuid[]; q jsonb; begin
  select auto_category into k from public.radio_channels where id=c and is_active;
  if k is null or exists (select 1 from public.radio_streams where channel_id=c and status<>'ended') then return; end if;
  select array_agg(id) into ids from (select id from public.radio_tracks where shared and category=k order by random() limit 200) x; if ids is null then return; end if;
  q := private.queue_items(ids);
  insert into public.radio_streams(channel_id,mode,title,queue,queue_at,queue_loop,is_auto) values (c,'music','İstek radyosu',q,now(),true,true) on conflict do nothing; end $$;
create function private.on_track() returns trigger language plpgsql security definer set search_path = '' as $$
declare r public.radio_streams; z record; begin
  if tg_op='DELETE' then
    for r in select * from public.radio_streams where is_auto and status='live' and queue @> jsonb_build_array(jsonb_build_object('id',old.id)) loop
      select * into z from private.queue_now(r); if z.at is null then continue; end if;
      if z.q->0->>'id'=old.id::text then z.at := now(); end if;
      select coalesce(jsonb_agg(x order by o),'[]') into z.q from jsonb_array_elements(z.q) with ordinality y(x,o) where x->>'id'<>old.id::text;
      if jsonb_array_length(z.q)=0 then update public.radio_streams set status='ended', ended_at=now() where id=r.id; else update public.radio_streams set queue=z.q, queue_at=z.at where id=r.id; end if; end loop;
    return null; end if;
  if new.shared and (tg_op='INSERT' or not old.shared) then
    for r in select s.* from public.radio_streams s join public.radio_channels c on c.id=s.channel_id where s.is_auto and s.status='live' and c.auto_category=new.category and jsonb_array_length(s.queue)<300 and not s.queue @> jsonb_build_array(jsonb_build_object('id',new.id)) loop
      select * into z from private.queue_now(r); update public.radio_streams set queue=z.q||private.queue_items(array[new.id]), queue_at=coalesce(z.at,now()) where id=r.id; end loop;
    perform private.auto_start(id) from public.radio_channels where auto_category=new.category; end if;
  return null; end $$;
create trigger on_track after insert or update of shared or delete on public.radio_tracks for each row execute function private.on_track();
create function public.istek_cal(p_channel uuid, p_track uuid) returns int language plpgsql security definer set search_path = '' as $$
declare n text := private.need_member(); r public.radio_streams; z record; it jsonb; pos int := 1; k text; begin
  select auto_category into k from public.radio_channels where id=p_channel and is_active; if k is null then raise exception 'ISTEK_KAPALI'; end if;
  if exists (select 1 from public.radio_mutes where channel_id=p_channel and user_id=auth.uid() and until>now()) then raise exception 'SUSTURULDUN'; end if;
  if (select count(*) from public.radio_requests where user_id=auth.uid() and created_at > now()-interval '10 minutes') >= 3 then raise exception 'COK_HIZLI'; end if;
  select jsonb_build_object('k', gen_random_uuid(),'id',t.id,'title',t.title,'artist',t.artist,'path',t.path,'ms',t.duration_ms,'by',n) into it from public.radio_tracks t where t.id=p_track and t.shared and t.category=k;
  if it is null then raise exception 'PARCA_YOK'; end if;
  perform private.auto_start(p_channel); select * into r from public.radio_streams where channel_id=p_channel and status<>'ended' for update;
  if not r.is_auto then insert into public.radio_requests(channel_id,user_id,author_name,body) values (p_channel,auth.uid(),n,left(it->>'title',200)); return 0; end if; -- DJ yayında: istek ona düşer
  select * into z from private.queue_now(r); if z.at is null then z.q := r.queue; z.at := now(); end if;
  if z.q->0->>'id'=p_track::text then raise exception 'SIMDI_CALIYOR'; end if;
  while pos < 20 and z.q->pos ? 'by' loop if z.q->pos->>'id'=p_track::text then raise exception 'ZATEN_SIRADA'; end if; pos := pos+1; end loop;
  select jsonb_agg(x order by o) into z.q from jsonb_array_elements(z.q) with ordinality y(x,o) where o=1 or x->>'id'<>p_track::text;
  if jsonb_array_length(z.q) <= pos then z.q := z.q||it; else z.q := jsonb_insert(z.q, array[pos::text], it); end if;
  update public.radio_streams set queue=z.q, queue_at=z.at where id=r.id;
  insert into public.radio_requests(channel_id,user_id,author_name,body,status) values (p_channel,auth.uid(),n,left(it->>'title',200),'queued'); return pos; end $$;

create or replace function public.stream_start(p_channel uuid, p_title text, p_host text default null, p_description text default null, p_mode text default 'mic')
returns uuid language plpgsql security definer set search_path = '' as $$
declare i uuid; c public.radio_channels; begin
  if not private.can_air(p_channel) then raise exception 'YETKI_YOK'; end if; select * into c from public.radio_channels where id=p_channel;
  if c.owner_id is not null and not exists (select 1 from public.radio_streams where channel_id=p_channel and started_at > now()-interval '2 hours') then
    insert into public.notifications(user_id,type,title,body) select f.user_id,'kanal',c.name||' yayında',trim(p_title) from public.channel_follows f where f.channel_id=p_channel limit 5000; end if;
  update public.radio_streams set status = 'ended', ended_at = now() where channel_id = p_channel and status <> 'ended';
  insert into public.radio_streams(channel_id, title, host, description, mode) values (p_channel, trim(p_title), nullif(trim(p_host),''), nullif(trim(p_description),''), p_mode) returning id into i;
  if c.owner_id is null then perform private.log('yayin_basladi', i::text, jsonb_build_object('title', p_title)); end if; return i; end $$;
create or replace function public.stream_end(p_stream uuid) returns void language plpgsql security definer set search_path = '' as $$
declare r public.radio_streams; begin r := private.my_stream(p_stream);
  update public.radio_streams set status='ended', ended_at=now() where id=p_stream; delete from public.radio_segments where stream_id = p_stream;
  if private.rank() >= 1 then perform private.log('yayin_bitti', p_stream::text); end if; perform private.auto_start(r.channel_id); end $$;
create or replace function public.staff_me() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role',(select role from public.user_roles where user_id=auth.uid()),'rank',private.rank(),
   'applied', exists(select 1 from public.staff_applications where user_id=auth.uid()),
   'channels', coalesce((select jsonb_agg(c.id) from public.radio_channels c where c.owner_id is null and private.can_air(c.id)),'[]')) $$;

alter table public.reports drop constraint reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type in ('radio_message','dua_post','dua_comment','profile','channel'));
create or replace function public.report_create(p_type text, p_target text, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare e text; begin perform private.need_member();
  if (select count(*) from public.reports where reporter_id=auth.uid() and created_at > now()-interval '1 hour') >= 15 then raise exception 'COK_HIZLI'; end if;
  e := case p_type when 'radio_message' then (select author_name||': '||body from public.radio_messages where id::text=p_target)
    when 'dua_post' then (select body from public.dua_wall_posts where id::text=p_target)
    when 'dua_comment' then (select author_name||': '||body from public.dua_comments where id::text=p_target)
    when 'channel' then (select c.name||' ('||p.display_name||'): '||coalesce(c.description,'') from public.radio_channels c left join public.profiles p on p.id=c.owner_id where c.id::text=p_target)
    else (select display_name from public.profiles where id::text=p_target) end;
  insert into public.reports(reporter_id,target_type,target_id,excerpt,reason) values (auth.uid(),p_type,p_target,left(e,400),trim(p_reason)); end $$;
create or replace function public.report_resolve(p_id bigint, p_remove boolean) returns void language plpgsql security definer set search_path = '' as $$
declare r public.reports; begin perform private.need_rank(1); select * into r from public.reports where id=p_id;
  if p_remove then
    if r.target_type='radio_message' then update public.radio_messages set is_deleted=true, body='' where id::text=r.target_id;
    elsif r.target_type='dua_post' then delete from public.dua_wall_posts where id::text=r.target_id;
    elsif r.target_type='channel' then perform private.close_channel(r.target_id::uuid);
    elsif r.target_type='dua_comment' then
      update public.dua_wall_posts set comment_count=greatest(0,comment_count-1) where id=(select post_id from public.dua_comments where id::text=r.target_id);
      delete from public.dua_comments where id::text=r.target_id; end if; end if;
  update public.reports set status='resolved', handled_by=auth.uid() where id=p_id;
  perform private.log('sikayet_kapatildi', r.target_type||':'||r.target_id, jsonb_build_object('kaldirildi',p_remove)); end $$;
create or replace function public.staff_ban(p_user uuid, p_ban boolean, p_reason text default null) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.can_manage(p_user);
  if p_ban then insert into public.user_bans(user_id,reason,banned_by) values (p_user,p_reason,auth.uid()) on conflict do nothing;
    perform private.close_channel(id) from public.radio_channels where owner_id=p_user;
  else delete from public.user_bans where user_id=p_user; update public.radio_channels set is_active=true where owner_id=p_user; end if;
  perform private.log(case when p_ban then 'uye_engellendi' else 'uye_engeli_kalkti' end, p_user::text, jsonb_build_object('neden',p_reason)); end $$;
create or replace function private.cleanup() returns void language plpgsql security definer set search_path = '' as $$ begin
  delete from public.radio_listeners where last_seen < now()-interval '10 minutes';
  update public.radio_streams set status='ended', ended_at=now() where status='live' and mode='mic' and coalesce(last_segment_at,started_at) < now()-interval '15 minutes';
  update public.radio_streams set status='ended', ended_at=now() where status='paused' and paused_at < now()-interval '6 hours';
  update public.radio_streams s set status='ended', ended_at=now() from public.radio_channels c where c.id=s.channel_id and c.owner_id is not null and s.status<>'ended' and s.started_at < now()-interval '12 hours' and private.listeners(c.id)=0;
  delete from public.radio_segments g using public.radio_streams s where s.id=g.stream_id and s.status='ended';
  delete from public.radio_messages where created_at < now()-interval '30 days';
  perform private.auto_start(id) from public.radio_channels where auto_category is not null; end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.rank(), private.banned(), private.can_air(uuid), private.can_mod(uuid), private.owns(uuid), private.may_upload(), private.air_stream(text) to anon, authenticated;
grant execute on function public.radio_now(uuid,uuid), public.kanallar(text) to anon, authenticated;
grant execute on function public.kanalim(), public.kanal_kaydet(text,text,text), public.kanal_sil(), public.kanal_takip(uuid), public.staff_kanal(uuid,boolean), public.staff_kanallar(text), public.istek_cal(uuid,uuid) to authenticated;
