-- NUR SOHBET: çekirdek şema (üyelik, yetki, radyo, DJ, dua). Yazma işlemleri yetki denetimli fonksiyonlardan geçer.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges revoke execute on functions from public;

-- ÜYELER -----------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique check (username ~ '^[a-z0-9_.]{3,24}$'),
  display_name text not null check (char_length(display_name) between 2 and 40),
  avatar_url text check (avatar_url is null or char_length(avatar_url) < 500),
  bio text check (char_length(bio) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.user_settings (
  user_id uuid primary key references public.profiles on delete cascade,
  city text, reduced_motion boolean not null default false,
  notif jsonb not null default '{}', updated_at timestamptz not null default now()
);
create table public.user_roles (
  user_id uuid primary key references public.profiles on delete cascade,
  role text not null check (role in ('moderator','operator','admin','superadmin')),
  granted_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create table public.staff_applications (
  user_id uuid primary key references public.profiles on delete cascade,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create table public.user_bans (
  user_id uuid primary key references public.profiles on delete cascade,
  reason text, banned_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create table public.blocked_users (
  blocker_id uuid references public.profiles on delete cascade,
  blocked_id uuid references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id), check (blocker_id <> blocked_id)
);
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles on delete set null,
  action text not null, target text, details jsonb, created_at timestamptz not null default now()
);
create index on public.audit_logs (created_at desc);
create table public.app_settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  type text not null, title text not null, body text, data jsonb,
  read_at timestamptz, created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);
create table public.reports (
  id bigint generated always as identity primary key,
  reporter_id uuid references public.profiles on delete set null,
  target_type text not null check (target_type in ('radio_message','dua_post','dua_comment','profile')),
  target_id text not null check (char_length(target_id) <= 60),
  excerpt text, reason text not null check (char_length(reason) between 2 and 300),
  status text not null default 'open' check (status in ('open','resolved')),
  handled_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create index on public.reports (status, created_at desc);
create table public.daily_content (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('ayet','hadis','dua')),
  title text, arabic text, body text not null, source text not null,
  show_on date, is_active boolean not null default true, created_at timestamptz not null default now()
);

create table private.admin_bootstrap (email text primary key);

create function private.rank() returns int language sql stable security definer set search_path = '' as $$
  select coalesce((select case role when 'superadmin' then 4 when 'admin' then 3 when 'operator' then 2 else 1 end
    from public.user_roles where user_id = auth.uid()
      and not exists (select 1 from public.user_bans b where b.user_id = auth.uid())), 0) $$;
create function private.banned() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_bans where user_id = auth.uid()) $$;
create function private.need_member() returns text language plpgsql stable security definer set search_path = '' as $$
declare n text; begin
  if auth.uid() is null then raise exception 'UYELIK_GEREKLI'; end if;
  if private.banned() then raise exception 'HESAP_ENGELLI'; end if;
  select display_name into n from public.profiles where id = auth.uid();
  if n is null then raise exception 'PROFIL_YOK'; end if;
  return n; end $$;
create function private.need_rank(r int) returns void language plpgsql stable security definer set search_path = '' as $$
begin if private.rank() < r then raise exception 'YETKI_YOK'; end if; end $$;
create function private.log(a text, t text, d jsonb default null) returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs(actor_id, action, target, details) values (auth.uid(), a, t, d) $$;

create function private.on_auth_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare n text; begin
  if tg_op = 'INSERT' then
    n := left(trim(coalesce(nullif(new.raw_user_meta_data->>'display_name',''), nullif(new.raw_user_meta_data->>'full_name',''),
         nullif(new.raw_user_meta_data->>'name',''), 'Misafir Üye')), 40);
    if char_length(n) < 2 then n := 'Üye'||n; end if;
    insert into public.profiles(id, display_name, username, avatar_url)
      values (new.id, n, 'nur_'||substr(md5(new.id::text),1,12), left(new.raw_user_meta_data->>'avatar_url', 499));
    insert into public.user_settings(user_id) values (new.id);
  end if;
  if new.email_confirmed_at is not null and (tg_op = 'INSERT' or old.email_confirmed_at is null)
     and exists (select 1 from private.admin_bootstrap where email = lower(new.email)) then
    insert into public.user_roles(user_id, role) values (new.id, 'superadmin') on conflict do nothing;
  end if;
  return new; end $$;
create trigger on_auth_user after insert or update of email_confirmed_at on auth.users for each row execute function private.on_auth_user();

-- RADYO ------------------------------------------------------------------
create table public.radio_channels (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (char_length(name) between 2 and 40),
  description text check (char_length(description) <= 300),
  logo_url text, sort int not null default 100, is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.radio_moderators (
  channel_id uuid references public.radio_channels on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  created_at timestamptz not null default now(), primary key (channel_id, user_id)
);
create index on public.radio_moderators (user_id);
create table public.radio_tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  artist text check (char_length(artist) <= 80),
  category text not null default 'ilahi' check (category in ('ilahi','kuran','sohbet','dua','ezan','diger')),
  path text not null unique, duration_ms int not null check (duration_ms between 1000 and 21600000),
  size_bytes bigint not null default 0,
  rights_confirmed boolean not null check (rights_confirmed),
  uploaded_by uuid references public.profiles on delete set null, created_at timestamptz not null default now()
);
create table public.radio_streams (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.radio_channels on delete cascade,
  mode text not null default 'mic' check (mode in ('mic','music','youtube')),
  status text not null default 'live' check (status in ('live','paused','ended')),
  title text not null check (char_length(title) between 2 and 100),
  host text check (char_length(host) <= 60), description text check (char_length(description) <= 500),
  queue jsonb not null default '[]', queue_at timestamptz, queue_loop boolean not null default false,
  youtube_id text check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'), youtube_at timestamptz,
  paused_at timestamptz, last_segment_at timestamptz,
  started_at timestamptz not null default now(), ended_at timestamptz,
  peak_listeners int not null default 0
);
create unique index one_open_stream on public.radio_streams (channel_id) where status <> 'ended';
create index on public.radio_streams (channel_id, started_at desc);
create table public.radio_segments (
  stream_id uuid references public.radio_streams on delete cascade,
  seq int not null check (seq >= 0), ms int not null check (ms between 200 and 20000),
  disc int not null default 0, created_at timestamptz not null default now(), primary key (stream_id, seq)
);
create table public.radio_programs (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.radio_channels on delete cascade,
  title text not null check (char_length(title) between 2 and 100), host text, description text,
  days smallint[] not null check (days <@ array[1,2,3,4,5,6,7]::smallint[] and cardinality(days) > 0),
  start_time time not null, end_time time not null, created_at timestamptz not null default now()
);
create index on public.radio_programs (channel_id);
create table public.radio_messages (
  id bigint generated always as identity primary key,
  channel_id uuid not null references public.radio_channels on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  author_name text not null, kind text not null default 'mesaj' check (kind in ('mesaj','selam','soru','konu')),
  body text not null check (char_length(body) <= 500),
  is_deleted boolean not null default false, on_air boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.radio_messages (channel_id, id desc);
create index on public.radio_messages (user_id, created_at desc);
create table public.radio_mutes (
  channel_id uuid references public.radio_channels on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  until timestamptz not null, created_at timestamptz not null default now(), primary key (channel_id, user_id)
);
create table public.radio_requests (
  id bigint generated always as identity primary key,
  channel_id uuid not null references public.radio_channels on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  author_name text not null, body text not null check (char_length(body) between 2 and 200),
  status text not null default 'new' check (status in ('new','queued','dismissed')),
  created_at timestamptz not null default now()
);
create index on public.radio_requests (channel_id, status, id desc);
create index on public.radio_requests (user_id);
create table public.radio_listeners (
  channel_id uuid references public.radio_channels on delete cascade,
  session_id uuid, last_seen timestamptz not null default now(), primary key (channel_id, session_id)
);
create index on public.radio_listeners (last_seen);

create function private.can_air(c uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.rank() >= 3 or (private.rank() = 2 and exists (select 1 from public.radio_moderators where channel_id = c and user_id = auth.uid())) $$;
create function private.can_mod(c uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.rank() >= 3 or (private.rank() >= 1 and exists (select 1 from public.radio_moderators where channel_id = c and user_id = auth.uid())) $$;
create function private.my_stream(s uuid) returns public.radio_streams language plpgsql security definer set search_path = '' as $$
declare r public.radio_streams; begin
  select * into r from public.radio_streams where id = s for update;
  if r.id is null or not private.can_air(r.channel_id) then raise exception 'YETKI_YOK'; end if;
  if r.status = 'ended' then raise exception 'YAYIN_BITTI'; end if;
  return r; end $$;
create function private.listeners(c uuid) returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.radio_listeners where channel_id = c and last_seen > now() - interval '80 seconds' $$;

-- Sırayı "şu an çalan ilk sırada" olacak biçimde yeniden kurar.
create function private.queue_now(r public.radio_streams, out q jsonb, out at timestamptz) language plpgsql stable set search_path = '' as $$
declare total bigint; el bigint; i int := 0; ms bigint; t timestamptz := coalesce(r.paused_at, now()); begin
  q := r.queue; at := r.queue_at;
  if jsonb_array_length(q) = 0 or at is null then q := '[]'; at := null; return; end if;
  select sum((x->>'ms')::bigint) into total from jsonb_array_elements(q) x;
  el := greatest(0, (extract(epoch from (t - at)) * 1000)::bigint);
  if r.queue_loop then el := el % total; elsif el >= total then q := '[]'; at := null; return; end if;
  loop ms := (q->i->>'ms')::bigint; exit when el < ms; el := el - ms; i := i + 1; end loop;
  select coalesce(jsonb_agg(x order by n), '[]') into q from (
    select x, n from jsonb_array_elements(r.queue) with ordinality a(x,n) where n > i
    union all select x, n + 100000 from jsonb_array_elements(r.queue) with ordinality a(x,n) where n <= i and r.queue_loop) z;
  at := now() - make_interval(secs => el / 1000.0);
end $$;
create function private.queue_items(t uuid[]) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('k', gen_random_uuid(), 'id', r.id, 'title', r.title, 'artist', r.artist, 'path', r.path, 'ms', r.duration_ms) order by u.n), '[]')
  from unnest(t) with ordinality u(id,n) join public.radio_tracks r on r.id = u.id $$;

create function public.stream_start(p_channel uuid, p_title text, p_host text default null, p_description text default null, p_mode text default 'mic')
returns uuid language plpgsql security definer set search_path = '' as $$
declare i uuid; begin
  if not private.can_air(p_channel) then raise exception 'YETKI_YOK'; end if;
  update public.radio_streams set status = 'ended', ended_at = now() where channel_id = p_channel and status <> 'ended';
  insert into public.radio_streams(channel_id, title, host, description, mode) values (p_channel, trim(p_title), nullif(trim(p_host),''), nullif(trim(p_description),''), p_mode) returning id into i;
  perform private.log('yayin_basladi', i::text, jsonb_build_object('title', p_title)); return i; end $$;
create function public.stream_end(p_stream uuid) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.my_stream(p_stream);
  update public.radio_streams set status='ended', ended_at=now() where id=p_stream;
  delete from public.radio_segments where stream_id = p_stream;
  perform private.log('yayin_bitti', p_stream::text); end $$;
create function public.stream_pause(p_stream uuid, p_paused boolean) returns void language plpgsql security definer set search_path = '' as $$
declare r public.radio_streams; begin r := private.my_stream(p_stream);
  if p_paused and r.status='live' then update public.radio_streams set status='paused', paused_at=now() where id=p_stream;
  elsif not p_paused and r.status='paused' then update public.radio_streams set status='live', paused_at=null, last_segment_at=now(),
    queue_at = queue_at + (now()-r.paused_at), youtube_at = youtube_at + (now()-r.paused_at) where id=p_stream; end if; end $$;
create function public.stream_info(p_stream uuid, p_title text, p_host text) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.my_stream(p_stream); update public.radio_streams set title=trim(p_title), host=nullif(trim(p_host),'') where id=p_stream; end $$;
-- Mikrofona ya da YouTube'a geçiş. Müzik sırası olduğu yerde bekler.
create function public.stream_mode(p_stream uuid, p_mode text, p_youtube text default null) returns void language plpgsql security definer set search_path = '' as $$
declare r public.radio_streams; q jsonb; a timestamptz; begin r := private.my_stream(p_stream);
  if r.mode = 'music' and p_mode <> 'music' then
    select z.q, z.at into q, a from private.queue_now(r) z;
    update public.radio_streams set queue=q, queue_at=null,
      queue_loop=queue_loop where id=p_stream;
  end if;
  if p_mode = 'youtube' then
    update public.radio_streams set mode='youtube', youtube_id=p_youtube, youtube_at=now(), status='live', paused_at=null where id=p_stream;
  elsif p_mode = 'mic' then
    delete from public.radio_segments where stream_id=p_stream;
    update public.radio_streams set mode='mic', status='live', paused_at=null, last_segment_at=now() where id=p_stream;
  elsif p_mode = 'music' then
    if r.mode <> 'music' then update public.radio_streams set mode='music', queue_at=now(), status='live', paused_at=null where id=p_stream; end if;
  else raise exception 'GECERSIZ'; end if; end $$;
create function public.dj_play(p_stream uuid, p_tracks uuid[], p_loop boolean default false) returns void language plpgsql security definer set search_path = '' as $$
declare q jsonb; begin perform private.my_stream(p_stream); q := private.queue_items(p_tracks[1:300]);
  if jsonb_array_length(q)=0 then raise exception 'PARCA_YOK'; end if;
  update public.radio_streams set mode='music', status='live', paused_at=null, queue=q, queue_at=now(), queue_loop=p_loop where id=p_stream; end $$;
-- p_action: add (sona ekle), next (sıradakine koy), now (hemen çal, kalan sıra dursun)
create function public.dj_add(p_stream uuid, p_track uuid, p_action text default 'add') returns void language plpgsql security definer set search_path = '' as $$
declare r public.radio_streams; q jsonb; a timestamptz; it jsonb; playing boolean; begin
  r := private.my_stream(p_stream); it := private.queue_items(array[p_track]);
  if jsonb_array_length(it)=0 then raise exception 'PARCA_YOK'; end if;
  if r.queue_at is null then q := r.queue; a := null; else select z.q, z.at into q, a from private.queue_now(r) z; end if;
  if jsonb_array_length(q) >= 300 then raise exception 'SIRA_DOLU'; end if;
  playing := r.mode='music' and a is not null;
  if p_action='now' then
    q := it || case when playing and not r.queue_loop then q - 0 else q end; a := now();
    update public.radio_streams set mode='music', status='live', paused_at=null, queue=q, queue_at=a where id=p_stream; return;
  elsif p_action='next' and jsonb_array_length(q)>0 then q := jsonb_insert(q, '{0}', it->0, playing);
  else q := q || it; end if;
  if r.mode='music' and a is null then a := now(); end if;
  if r.mode='music' and r.status='paused' and playing then a := a + (r.paused_at - now()); end if;
  update public.radio_streams set queue=q, queue_at=a where id=p_stream; end $$;
create function public.dj_edit(p_stream uuid, p_action text, p_key uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare r public.radio_streams; q jsonb; a timestamptz; begin r := private.my_stream(p_stream);
  if r.queue_at is null then q := r.queue; a := null; else select z.q, z.at into q, a from private.queue_now(r) z; end if;
  if p_action='skip' then
    if jsonb_array_length(q)>0 then q := case when r.queue_loop then (q - 0) || jsonb_build_array(q->0) else q - 0 end; end if;
    a := case when jsonb_array_length(q)>0 and r.mode='music' then now() end;
    update public.radio_streams set queue=q, queue_at=a, status='live', paused_at=null where id=p_stream; return;
  elsif p_action='remove' then
    if q->0->>'k' = p_key::text and a is not null then raise exception 'SU_AN_CALIYOR'; end if;
    select coalesce(jsonb_agg(x order by n),'[]') into q from jsonb_array_elements(q) with ordinality z(x,n) where x->>'k' <> p_key::text;
  elsif p_action='loop' then null;
  else raise exception 'GECERSIZ'; end if;
  if r.status='paused' and a is not null then a := a + (r.paused_at - now()); end if;
  update public.radio_streams set queue=q, queue_at=a, queue_loop = case when p_action='loop' then not r.queue_loop else r.queue_loop end where id=p_stream; end $$;
create function public.push_segment(p_stream uuid, p_seq int, p_ms int, p_disc int) returns void language plpgsql security definer set search_path = '' as $$
declare r public.radio_streams; begin r := private.my_stream(p_stream);
  if r.mode <> 'mic' then return; end if;
  insert into public.radio_segments(stream_id, seq, ms, disc) values (p_stream, p_seq, p_ms, p_disc) on conflict do nothing;
  delete from public.radio_segments where stream_id=p_stream and seq < p_seq - 30;
  update public.radio_streams set last_segment_at=now() where id=p_stream and (last_segment_at is null or last_segment_at < now() - interval '20 seconds'); end $$;
-- HLS çalma listesi (canlı mikrofon)
create function public.radio_playlist(p_slug text) returns text language sql stable security definer set search_path = '' as $$
  with s as (select st.id from public.radio_streams st join public.radio_channels c on c.id=st.channel_id where c.slug=p_slug and c.is_active and st.status='live' and st.mode='mic'),
  g as (select * from (select x.* from public.radio_segments x join s on s.id=x.stream_id order by seq desc limit 8) y order by seq),
  l as (select g.*, lag(disc) over (order by seq) pd from g)
  select case when count(*) >= 2 then
    E'#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:'||ceil(max(ms)/1000.0)::int||E'\n#EXT-X-MEDIA-SEQUENCE:'||min(seq)||E'\n#EXT-X-DISCONTINUITY-SEQUENCE:'||min(disc)||E'\n'||
    string_agg(case when pd is not null and pd<>disc then E'#EXT-X-DISCONTINUITY\n' else '' end||'#EXTINF:'||to_char(ms/1000.0,'FM990.000')||E',\n{BASE}/'||stream_id||'/'||seq||E'.aac\n', '' order by seq) end from l $$;
create function public.radio_ping(p_channel uuid, p_session uuid, p_leave boolean default false) returns int language plpgsql security definer set search_path = '' as $$
declare n int; begin
  if p_leave then delete from public.radio_listeners where channel_id=p_channel and session_id=p_session;
  else insert into public.radio_listeners(channel_id, session_id) values (p_channel, p_session) on conflict (channel_id, session_id) do update set last_seen=now(); end if;
  n := private.listeners(p_channel);
  update public.radio_streams set peak_listeners=n where channel_id=p_channel and status<>'ended' and peak_listeners < n;
  return n; end $$;
create function public.radio_now() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', extract(epoch from clock_timestamp())*1000, 'channels', coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,'slug',c.slug,'name',c.name,'description',c.description,'logo_url',c.logo_url,'listeners',private.listeners(c.id),
    'stream', case when s.id is not null then to_jsonb(s) - 'last_segment_at' end) order by c.sort, c.name), '[]'))
  from public.radio_channels c left join public.radio_streams s on s.channel_id=c.id and s.status<>'ended'
    and not (s.mode='mic' and s.status='live' and coalesce(s.last_segment_at, s.started_at) < now() - interval '90 seconds')
  where c.is_active $$;

create function public.radio_send(p_channel uuid, p_body text, p_kind text default 'mesaj') returns bigint language plpgsql security definer set search_path = '' as $$
declare n text := private.need_member(); i bigint; begin
  p_body := trim(p_body); if char_length(p_body) < 1 then raise exception 'BOS_MESAJ'; end if;
  if exists (select 1 from public.radio_mutes where channel_id=p_channel and user_id=auth.uid() and until>now()) then raise exception 'SUSTURULDUN'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  if (select count(*) from public.radio_messages where user_id=auth.uid() and created_at > now()-interval '30 seconds') >= 6
    or exists (select 1 from public.radio_messages where user_id=auth.uid() and body=p_body and created_at > now()-interval '30 seconds') then raise exception 'COK_HIZLI'; end if;
  insert into public.radio_messages(channel_id,user_id,author_name,body,kind) values (p_channel,auth.uid(),n,p_body,p_kind) returning id into i; return i; end $$;
create function public.radio_moderate(p_message bigint, p_action text, p_minutes int default 60) returns void language plpgsql security definer set search_path = '' as $$
declare m public.radio_messages; begin
  select * into m from public.radio_messages where id=p_message;
  if m.id is null or not private.can_mod(m.channel_id) then raise exception 'YETKI_YOK'; end if;
  if p_action='delete' then update public.radio_messages set is_deleted=true, body='' where id=p_message;
  elsif p_action='on_air' then update public.radio_messages set on_air=true where id=p_message;
  elsif p_action='mute' then insert into public.radio_mutes(channel_id,user_id,until) values (m.channel_id,m.user_id,now()+make_interval(mins=>least(p_minutes,43200)))
    on conflict (channel_id,user_id) do update set until=excluded.until;
  else raise exception 'GECERSIZ'; end if;
  perform private.log('sohbet_'||p_action, m.user_id::text, jsonb_build_object('mesaj', m.body)); end $$;
create function public.song_request(p_channel uuid, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare n text := private.need_member(); begin
  if (select count(*) from public.radio_requests where user_id=auth.uid() and created_at > now()-interval '10 minutes') >= 3 then raise exception 'COK_HIZLI'; end if;
  if exists (select 1 from public.radio_mutes where channel_id=p_channel and user_id=auth.uid() and until>now()) then raise exception 'SUSTURULDUN'; end if;
  insert into public.radio_requests(channel_id,user_id,author_name,body) values (p_channel,auth.uid(),n,trim(p_body)); end $$;
create function public.song_request_set(p_id bigint, p_status text) returns void language plpgsql security definer set search_path = '' as $$
declare r public.radio_requests; begin select * into r from public.radio_requests where id=p_id;
  if r.id is null or not private.can_mod(r.channel_id) then raise exception 'YETKI_YOK'; end if;
  update public.radio_requests set status=p_status where id=p_id;
  if p_status='queued' then insert into public.notifications(user_id,type,title,body) values (r.user_id,'istek','İsteğin sıraya alındı',r.body); end if; end $$;

-- DUA --------------------------------------------------------------------
create table public.dua_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  author_name text not null,
  category text not null check (category in ('kendim','ailem','hasta','vefat','diger')),
  body text not null check (char_length(body) between 5 and 1000),
  is_anonymous boolean not null default false, admins_only boolean not null default true,
  allow_on_air boolean not null default false,
  status text not null default 'new' check (status in ('new','read','archived','rejected')),
  read_at timestamptz, created_at timestamptz not null default now()
);
create index on public.dua_requests (status, created_at desc);
create index on public.dua_requests (user_id, created_at desc);
create table public.dua_request_permissions (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.dua_requests on delete cascade,
  allow_on_air boolean not null, admins_only boolean not null, changed_at timestamptz not null default now()
);
create index on public.dua_request_permissions (request_id);
create table public.dua_wall_posts (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.dua_requests on delete cascade,
  author_name text not null, category text not null, body text not null,
  amin_count int not null default 0, comment_count int not null default 0, created_at timestamptz not null default now()
);
create index on public.dua_wall_posts (created_at desc);
create table public.dua_amens (
  post_id uuid references public.dua_wall_posts on delete cascade, user_id uuid references public.profiles on delete cascade,
  created_at timestamptz not null default now(), primary key (post_id, user_id)
);
create index on public.dua_amens (user_id);
create table public.dua_comments (
  id bigint generated always as identity primary key,
  post_id uuid not null references public.dua_wall_posts on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  author_name text not null, body text not null check (char_length(body) between 2 and 300), created_at timestamptz not null default now()
);
create index on public.dua_comments (post_id, id);
create index on public.dua_comments (user_id);

create function public.dua_submit(p_body text, p_category text, p_anonymous boolean, p_admins_only boolean, p_on_air boolean) returns uuid language plpgsql security definer set search_path = '' as $$
declare n text := private.need_member(); i uuid; begin
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  if (select count(*) from public.dua_requests where user_id=auth.uid() and created_at > now()-interval '1 hour') >= 5 then raise exception 'COK_HIZLI'; end if;
  insert into public.dua_requests(user_id,author_name,category,body,is_anonymous,admins_only,allow_on_air)
    values (auth.uid(), n, p_category, trim(p_body), coalesce(p_anonymous,false), coalesce(p_admins_only,true), coalesce(p_on_air,false)) returning id into i;
  insert into public.dua_request_permissions(request_id,allow_on_air,admins_only) values (i, coalesce(p_on_air,false), coalesce(p_admins_only,true)); return i; end $$;
create function public.dua_consent(p_id uuid, p_admins_only boolean, p_on_air boolean) returns void language plpgsql security definer set search_path = '' as $$
begin update public.dua_requests set admins_only=p_admins_only, allow_on_air=p_on_air where id=p_id and user_id=auth.uid();
  if not found then raise exception 'YETKI_YOK'; end if;
  if p_admins_only then delete from public.dua_wall_posts where request_id=p_id; end if;
  insert into public.dua_request_permissions(request_id,allow_on_air,admins_only) values (p_id,p_on_air,p_admins_only); end $$;
-- Ekip listesi: isim gizlenmişse gerçek isim ve üye kimliği hiç gönderilmez.
create function public.staff_duas(p_status text default 'new', p_limit int default 100) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.need_rank(1);
  return (select coalesce(jsonb_agg(x),'[]') from (select d.id, d.category, d.body, case when d.is_anonymous then 'Anonim' else d.author_name end author_name,
    d.admins_only, d.allow_on_air, d.status, d.created_at, exists(select 1 from public.dua_wall_posts w where w.request_id=d.id) on_wall
    from public.dua_requests d where d.status=p_status order by d.created_at desc limit least(p_limit,200)) x); end $$;
create function public.staff_dua_action(p_id uuid, p_action text, p_channel text default null) returns void language plpgsql security definer set search_path = '' as $$
declare d public.dua_requests; begin perform private.need_rank(1);
  select * into d from public.dua_requests where id=p_id for update; if d.id is null then raise exception 'BULUNAMADI'; end if;
  if p_action='read' then
    if private.rank() < 2 then raise exception 'YETKI_YOK'; end if;
    if not d.allow_on_air then raise exception 'YAYIN_IZNI_YOK'; end if;
    update public.dua_requests set status='read', read_at=now() where id=p_id;
    insert into public.notifications(user_id,type,title,body) values (d.user_id,'dua','Dua isteğin yayında okundu', coalesce(p_channel||' yayınında dua edildi.','Allah kabul etsin.'));
  elsif p_action='wall' then
    if d.admins_only then raise exception 'DUVAR_IZNI_YOK'; end if;
    insert into public.dua_wall_posts(request_id,author_name,category,body) values (p_id, case when d.is_anonymous then 'Anonim' else d.author_name end, d.category, d.body) on conflict do nothing;
  elsif p_action='unwall' then delete from public.dua_wall_posts where request_id=p_id;
  elsif p_action='archive' then update public.dua_requests set status='archived' where id=p_id;
  elsif p_action='reject' then update public.dua_requests set status='rejected' where id=p_id; delete from public.dua_wall_posts where request_id=p_id;
  elsif p_action='restore' then update public.dua_requests set status='new' where id=p_id;
  else raise exception 'GECERSIZ'; end if;
  perform private.log('dua_'||p_action, p_id::text); end $$;
create function public.dua_amen(p_post uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare mine boolean; n int; begin perform private.need_member();
  delete from public.dua_amens where post_id=p_post and user_id=auth.uid(); mine := not found;
  if mine then insert into public.dua_amens(post_id,user_id) values (p_post,auth.uid()); end if;
  update public.dua_wall_posts set amin_count = amin_count + case when mine then 1 else -1 end where id=p_post returning amin_count into n;
  return jsonb_build_object('mine',mine,'count',n); end $$;
create function public.dua_comment(p_post uuid, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare n text := private.need_member(); begin
  if (select count(*) from public.dua_comments where user_id=auth.uid() and created_at > now()-interval '1 minute') >= 4 then raise exception 'COK_HIZLI'; end if;
  insert into public.dua_comments(post_id,user_id,author_name,body) values (p_post,auth.uid(),n,trim(p_body));
  update public.dua_wall_posts set comment_count=comment_count+1 where id=p_post; end $$;
create function public.dua_comment_delete(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare p uuid; begin
  delete from public.dua_comments where id=p_id and (user_id=auth.uid() or private.rank()>=1) returning post_id into p;
  if p is null then raise exception 'YETKI_YOK'; end if;
  update public.dua_wall_posts set comment_count=greatest(0,comment_count-1) where id=p; end $$;

-- YÖNETİM ----------------------------------------------------------------
create function public.report_create(p_type text, p_target text, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare e text; begin perform private.need_member();
  if (select count(*) from public.reports where reporter_id=auth.uid() and created_at > now()-interval '1 hour') >= 15 then raise exception 'COK_HIZLI'; end if;
  e := case p_type when 'radio_message' then (select author_name||': '||body from public.radio_messages where id::text=p_target)
    when 'dua_post' then (select body from public.dua_wall_posts where id::text=p_target)
    when 'dua_comment' then (select author_name||': '||body from public.dua_comments where id::text=p_target)
    else (select display_name from public.profiles where id::text=p_target) end;
  insert into public.reports(reporter_id,target_type,target_id,excerpt,reason) values (auth.uid(),p_type,p_target,left(e,400),trim(p_reason)); end $$;
create function public.report_resolve(p_id bigint, p_remove boolean) returns void language plpgsql security definer set search_path = '' as $$
declare r public.reports; begin perform private.need_rank(1); select * into r from public.reports where id=p_id;
  if p_remove then
    if r.target_type='radio_message' then update public.radio_messages set is_deleted=true, body='' where id::text=r.target_id;
    elsif r.target_type='dua_post' then delete from public.dua_wall_posts where id::text=r.target_id;
    elsif r.target_type='dua_comment' then
      update public.dua_wall_posts set comment_count=greatest(0,comment_count-1) where id=(select post_id from public.dua_comments where id::text=r.target_id);
      delete from public.dua_comments where id::text=r.target_id; end if; end if;
  update public.reports set status='resolved', handled_by=auth.uid() where id=p_id;
  perform private.log('sikayet_kapatildi', r.target_type||':'||r.target_id, jsonb_build_object('kaldirildi',p_remove)); end $$;
create function public.staff_me() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role',(select role from public.user_roles where user_id=auth.uid()),'rank',private.rank(),
   'applied', exists(select 1 from public.staff_applications where user_id=auth.uid()),
   'channels', coalesce((select jsonb_agg(c.id) from public.radio_channels c where private.can_air(c.id)),'[]')) $$;
create function public.staff_apply(p_note text) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.need_member(); insert into public.staff_applications(user_id,note) values (auth.uid(),left(trim(p_note),300)) on conflict (user_id) do update set note=excluded.note; end $$;
create function public.staff_stats() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.need_rank(1);
  return jsonb_build_object('listeners',(select count(*) from public.radio_listeners where last_seen>now()-interval '80 seconds'),
   'live',(select count(*) from public.radio_streams where status<>'ended'),'members',(select count(*) from public.profiles),
   'new_members',(select count(*) from public.profiles where created_at>now()-interval '7 days'),
   'duas',(select count(*) from public.dua_requests where status='new'),'reports',(select count(*) from public.reports where status='open'),
   'applications',(select count(*) from public.staff_applications),
   'tracks',(select count(*) from public.radio_tracks),'storage',(select coalesce(sum(size_bytes),0) from public.radio_tracks)); end $$;
create function public.staff_users(p_search text default '', p_only_staff boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.need_rank(3);
  return (select coalesce(jsonb_agg(x),'[]') from (select p.id,p.display_name,p.username,p.avatar_url,p.created_at,u.email,r.role,
     a.note application, a.user_id is not null applied, b.user_id is not null banned,
     coalesce((select jsonb_agg(channel_id) from public.radio_moderators m where m.user_id=p.id),'[]') channels
    from public.profiles p join auth.users u on u.id=p.id left join public.user_roles r on r.user_id=p.id
      left join public.staff_applications a on a.user_id=p.id left join public.user_bans b on b.user_id=p.id
    where (not p_only_staff or r.role is not null or a.user_id is not null)
      and (coalesce(p_search,'')='' or position(lower(p_search) in lower(p.display_name||' '||coalesce(p.username,'')||' '||coalesce(u.email,'')))>0)
    order by (a.user_id is not null) desc, r.role is null, p.created_at desc limit 60) x); end $$;
create function private.can_manage(t uuid) returns void language plpgsql stable security definer set search_path = '' as $$
declare tr text; begin
  if t = auth.uid() then raise exception 'KENDI_HESABIN'; end if;
  select role into tr from public.user_roles where user_id=t;
  if private.rank() < 3 or (tr in ('admin','superadmin') and private.rank() < 4) or tr='superadmin' then raise exception 'YETKI_YOK'; end if; end $$;
create function public.staff_set_role(p_user uuid, p_role text, p_channels uuid[] default '{}') returns void language plpgsql security definer set search_path = '' as $$
begin perform private.can_manage(p_user);
  if p_role='superadmin' or (p_role='admin' and private.rank()<4) then raise exception 'YETKI_YOK'; end if;
  delete from public.radio_moderators where user_id=p_user;
  if p_role is null then delete from public.user_roles where user_id=p_user;
  else insert into public.user_roles(user_id,role,granted_by) values (p_user,p_role,auth.uid()) on conflict (user_id) do update set role=excluded.role, granted_by=excluded.granted_by;
    insert into public.radio_moderators(channel_id,user_id) select c, p_user from unnest(p_channels) c on conflict do nothing;
    insert into public.notifications(user_id,type,title,body) values (p_user,'yetki','Ekip yetkin güncellendi',null); end if;
  delete from public.staff_applications where user_id=p_user;
  perform private.log('yetki_degisti', p_user::text, jsonb_build_object('rol',p_role)); end $$;
create function public.staff_ban(p_user uuid, p_ban boolean, p_reason text default null) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.can_manage(p_user);
  if p_ban then insert into public.user_bans(user_id,reason,banned_by) values (p_user,p_reason,auth.uid()) on conflict do nothing;
  else delete from public.user_bans where user_id=p_user; end if;
  perform private.log(case when p_ban then 'uye_engellendi' else 'uye_engeli_kalkti' end, p_user::text, jsonb_build_object('neden',p_reason)); end $$;
create function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin if auth.uid() is null then raise exception 'UYELIK_GEREKLI'; end if; delete from auth.users where id=auth.uid(); end $$;
create function private.audit_row() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform private.log(tg_table_name||'_'||lower(tg_op), coalesce(to_jsonb(new),to_jsonb(old))->>case when tg_table_name='app_settings' then 'key' else 'id' end); return null; end $$;

-- RLS --------------------------------------------------------------------
do $$ declare t text; begin foreach t in array array['profiles','user_settings','user_roles','staff_applications','user_bans','blocked_users','audit_logs','app_settings','notifications','reports','daily_content',
 'radio_channels','radio_moderators','radio_tracks','radio_streams','radio_segments','radio_programs','radio_messages','radio_mutes','radio_requests','radio_listeners','dua_requests','dua_request_permissions','dua_wall_posts','dua_amens','dua_comments']
 loop execute format('alter table public.%I enable row level security; revoke all on public.%I from anon, authenticated', t, t); end loop;
 foreach t in array array['radio_channels','radio_programs','radio_tracks','daily_content','app_settings'] loop
  execute format('create trigger audit after insert or update or delete on public.%I for each row execute function private.audit_row()', t); end loop; end $$;

grant select on public.profiles to authenticated; grant update (username, display_name, avatar_url, bio, updated_at) on public.profiles to authenticated;
create policy r on public.profiles for select to authenticated using (true);
create policy u on public.profiles for update to authenticated using (id=(select auth.uid())) with check (id=(select auth.uid()) and not private.banned());
grant select, update (city, reduced_motion, notif, updated_at) on public.user_settings to authenticated;
create policy a on public.user_settings for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
grant select on public.user_roles to authenticated; create policy r on public.user_roles for select to authenticated using (user_id=(select auth.uid()));
grant select, insert, delete on public.blocked_users to authenticated;
create policy a on public.blocked_users for all to authenticated using (blocker_id=(select auth.uid())) with check (blocker_id=(select auth.uid()));
grant select on public.audit_logs to authenticated; create policy r on public.audit_logs for select to authenticated using ((select private.rank())>=3);
grant select on public.app_settings to anon, authenticated; create policy r on public.app_settings for select to anon, authenticated using (true);
grant insert, update on public.app_settings to authenticated; create policy i on public.app_settings for insert to authenticated with check ((select private.rank())>=3);
create policy u on public.app_settings for update to authenticated using ((select private.rank())>=3);
grant select, update (read_at), delete on public.notifications to authenticated;
create policy a on public.notifications for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
grant select on public.reports to authenticated; create policy r on public.reports for select to authenticated using ((select private.rank())>=1);
grant select on public.daily_content to anon, authenticated; create policy r on public.daily_content for select to anon, authenticated using (is_active or (select private.rank())>=3);
grant insert, update, delete on public.daily_content to authenticated;
create policy i on public.daily_content for insert to authenticated with check ((select private.rank())>=3);
create policy u on public.daily_content for update to authenticated using ((select private.rank())>=3);
create policy d on public.daily_content for delete to authenticated using ((select private.rank())>=3);
grant select on public.radio_channels, public.radio_programs, public.radio_streams to anon, authenticated;
create policy r on public.radio_channels for select to anon, authenticated using (is_active or (select private.rank())>=3);
create policy r on public.radio_programs for select to anon, authenticated using (true);
create policy r on public.radio_streams for select to anon, authenticated using (true);
grant insert, update, delete on public.radio_channels, public.radio_programs to authenticated;
create policy i on public.radio_channels for insert to authenticated with check ((select private.rank())>=3);
create policy u on public.radio_channels for update to authenticated using ((select private.rank())>=3);
create policy d on public.radio_channels for delete to authenticated using ((select private.rank())>=4);
create policy i on public.radio_programs for insert to authenticated with check (private.can_air(channel_id));
create policy u on public.radio_programs for update to authenticated using (private.can_air(channel_id)) with check (private.can_air(channel_id));
create policy d on public.radio_programs for delete to authenticated using (private.can_air(channel_id));
grant select, insert, update (title, artist, category), delete on public.radio_tracks to authenticated;
create policy r on public.radio_tracks for select to authenticated using ((select private.rank())>=2);
create policy i on public.radio_tracks for insert to authenticated with check ((select private.rank())>=2 and uploaded_by=(select auth.uid()));
create policy u on public.radio_tracks for update to authenticated using ((select private.rank())>=2);
create policy d on public.radio_tracks for delete to authenticated using ((select private.rank())>=3 or ((select private.rank())=2 and uploaded_by=(select auth.uid())));
grant select on public.radio_messages to anon, authenticated; create policy r on public.radio_messages for select to anon, authenticated using (true);
grant select on public.radio_requests to authenticated; create policy r on public.radio_requests for select to authenticated using (user_id=(select auth.uid()) or private.can_mod(channel_id));
grant select, delete on public.dua_requests to authenticated;
create policy r on public.dua_requests for select to authenticated using (user_id=(select auth.uid()));
create policy d on public.dua_requests for delete to authenticated using (user_id=(select auth.uid()));
grant select on public.dua_wall_posts, public.dua_comments to anon, authenticated;
create policy r on public.dua_wall_posts for select to anon, authenticated using (true);
create policy r on public.dua_comments for select to anon, authenticated using (true);
grant select on public.dua_amens to authenticated; create policy r on public.dua_amens for select to authenticated using (user_id=(select auth.uid()));

revoke execute on all functions in schema public, private from public, anon, authenticated;
grant execute on function private.rank(), private.banned(), private.can_air(uuid), private.can_mod(uuid) to anon, authenticated;
grant execute on function public.radio_now(), public.radio_ping(uuid,uuid,boolean), public.radio_playlist(text) to anon, authenticated;
do $$ declare f text; begin for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace='public'::regnamespace and p.prosecdef loop
  execute 'grant execute on function '||f||' to authenticated, service_role'; end loop; end $$;

-- GERÇEK ZAMANLI ---------------------------------------------------------
alter publication supabase_realtime add table public.radio_streams, public.radio_messages, public.radio_requests, public.notifications, public.dua_wall_posts;

-- DEPOLAMA ---------------------------------------------------------------
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('radio-live','radio-live',true,1048576,array['audio/aac']),
 ('radio-library','radio-library',true,52428800,array['audio/mpeg','audio/mp4','audio/aac','audio/x-m4a','audio/ogg','audio/wav','audio/x-wav']),
 ('avatars','avatars',true,2097152,array['image/jpeg','image/png','image/webp']),
 ('channel-logos','channel-logos',true,2097152,array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
create function private.air_stream(f text) returns boolean language sql stable security definer set search_path = '' as $$
  select private.rank() >= 3 or exists (select 1 from public.radio_streams where id::text=split_part(f,'/',1) and private.can_air(channel_id)) $$;
revoke execute on function private.air_stream(text) from public; grant execute on function private.air_stream(text) to authenticated;
create policy nur_live_i on storage.objects for insert to authenticated with check (bucket_id='radio-live' and private.air_stream(name));
create policy nur_live_s on storage.objects for select to authenticated using (bucket_id='radio-live' and private.air_stream(name));
create policy nur_live_d on storage.objects for delete to authenticated using (bucket_id='radio-live' and private.air_stream(name));
create policy nur_lib_i on storage.objects for insert to authenticated with check (bucket_id='radio-library' and (select private.rank())>=2 and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy nur_lib_s on storage.objects for select to authenticated using (bucket_id='radio-library' and (select private.rank())>=2);
create policy nur_lib_d on storage.objects for delete to authenticated using (bucket_id='radio-library' and ((select private.rank())>=3 or ((select private.rank())=2 and (storage.foldername(name))[1]=(select auth.uid())::text)));
create policy nur_av on storage.objects for all to authenticated using (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text) with check (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy nur_logo on storage.objects for all to authenticated using (bucket_id='channel-logos' and (select private.rank())>=3) with check (bucket_id='channel-logos' and (select private.rank())>=3);

-- TEMİZLİK ---------------------------------------------------------------
create extension if not exists pg_cron;
create function private.cleanup() returns void language plpgsql security definer set search_path = '' as $$ begin
  delete from public.radio_listeners where last_seen < now()-interval '10 minutes';
  update public.radio_streams set status='ended', ended_at=now() where status='live' and mode='mic' and coalesce(last_segment_at,started_at) < now()-interval '15 minutes';
  update public.radio_streams set status='ended', ended_at=now() where status='paused' and paused_at < now()-interval '6 hours';
  delete from public.radio_segments g using public.radio_streams s where s.id=g.stream_id and s.status='ended';
  delete from public.radio_messages where created_at < now()-interval '30 days';
end $$;
revoke execute on function private.cleanup() from public;
select cron.schedule('nur-temizlik','*/5 * * * *','select private.cleanup()');
