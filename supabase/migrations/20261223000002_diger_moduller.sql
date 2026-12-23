-- Sonraki fazların tabloları. RLS açık ve istemciye hiçbir yetki verilmedi: modül etkinleşene kadar tamamen kilitli.
create table public.friendships (user_id uuid references public.profiles on delete cascade, friend_id uuid references public.profiles on delete cascade, status text not null default 'pending' check (status in ('pending','accepted')), created_at timestamptz not null default now(), primary key (user_id, friend_id), check (user_id<>friend_id));
create table public.follows (follower_id uuid references public.profiles on delete cascade, followed_id uuid references public.profiles on delete cascade, created_at timestamptz not null default now(), primary key (follower_id, followed_id), check (follower_id<>followed_id));
create table public.groups (id uuid primary key default gen_random_uuid(), name text not null, description text, rules text, is_private boolean not null default false, invite_code text unique, owner_id uuid references public.profiles on delete set null, created_at timestamptz not null default now());
create table public.group_members (group_id uuid references public.groups on delete cascade, user_id uuid references public.profiles on delete cascade, role text not null default 'member' check (role in ('member','moderator','owner','pending')), created_at timestamptz not null default now(), primary key (group_id, user_id));
create table public.posts (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles on delete cascade, group_id uuid references public.groups on delete cascade, body text check (char_length(body)<=3000), created_at timestamptz not null default now());
create table public.post_media (id bigint generated always as identity primary key, post_id uuid not null references public.posts on delete cascade, path text not null, kind text not null check (kind in ('image','video')), sort int not null default 0);
create table public.comments (id bigint generated always as identity primary key, post_id uuid not null references public.posts on delete cascade, user_id uuid not null references public.profiles on delete cascade, body text not null check (char_length(body)<=1000), created_at timestamptz not null default now());
create table public.likes (post_id uuid references public.posts on delete cascade, user_id uuid references public.profiles on delete cascade, created_at timestamptz not null default now(), primary key (post_id, user_id));
create table public.saved_posts (post_id uuid references public.posts on delete cascade, user_id uuid references public.profiles on delete cascade, created_at timestamptz not null default now(), primary key (post_id, user_id));
create table public.conversations (id uuid primary key default gen_random_uuid(), is_group boolean not null default false, title text, created_at timestamptz not null default now());
create table public.conversation_members (conversation_id uuid references public.conversations on delete cascade, user_id uuid references public.profiles on delete cascade, last_read_at timestamptz, created_at timestamptz not null default now(), primary key (conversation_id, user_id));
create table public.messages (id bigint generated always as identity primary key, conversation_id uuid not null references public.conversations on delete cascade, user_id uuid references public.profiles on delete set null, body text check (char_length(body)<=4000), media_path text, kind text not null default 'text' check (kind in ('text','image','audio')), created_at timestamptz not null default now());
create table public.audio_rooms (id uuid primary key default gen_random_uuid(), title text not null, owner_id uuid references public.profiles on delete set null, is_private boolean not null default false, invite_code text unique, status text not null default 'open' check (status in ('open','closed')), created_at timestamptz not null default now());
create table public.room_members (room_id uuid references public.audio_rooms on delete cascade, user_id uuid references public.profiles on delete cascade, role text not null default 'listener' check (role in ('listener','speaker')), hand_raised boolean not null default false, created_at timestamptz not null default now(), primary key (room_id, user_id));
create table public.room_moderators (room_id uuid references public.audio_rooms on delete cascade, user_id uuid references public.profiles on delete cascade, primary key (room_id, user_id));
create table public.live_streams (id uuid primary key default gen_random_uuid(), host_id uuid references public.profiles on delete set null, title text not null, description text, status text not null default 'scheduled' check (status in ('scheduled','live','ended')), starts_at timestamptz, ended_at timestamptz, created_at timestamptz not null default now());
create table public.stream_comments (id bigint generated always as identity primary key, stream_id uuid not null references public.live_streams on delete cascade, user_id uuid references public.profiles on delete cascade, body text not null check (char_length(body)<=500), created_at timestamptz not null default now());
create table public.videos (id uuid primary key default gen_random_uuid(), user_id uuid references public.profiles on delete cascade, path text not null, caption text, duration_s int check (duration_s between 15 and 180), status text not null default 'pending' check (status in ('pending','approved','rejected')), created_at timestamptz not null default now());
create table public.video_likes (video_id uuid references public.videos on delete cascade, user_id uuid references public.profiles on delete cascade, created_at timestamptz not null default now(), primary key (video_id, user_id));
create table public.quran_bookmarks (user_id uuid references public.profiles on delete cascade, surah smallint check (surah between 1 and 114), ayah smallint, created_at timestamptz not null default now(), primary key (user_id, surah, ayah));
create table public.reading_progress (user_id uuid primary key references public.profiles on delete cascade, surah smallint not null, ayah smallint not null, updated_at timestamptz not null default now());
create table public.prayer_settings (user_id uuid primary key references public.profiles on delete cascade, city text, method text, notif jsonb not null default '{}');
create table public.learning_courses (id uuid primary key default gen_random_uuid(), title text not null, sort int not null default 0);
create table public.learning_lessons (id uuid primary key default gen_random_uuid(), course_id uuid not null references public.learning_courses on delete cascade, title text not null, body text, sort int not null default 0);
create table public.subscriptions (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles on delete cascade, product text not null, store text not null, status text not null, expires_at timestamptz, created_at timestamptz not null default now());
create table public.radio_reports (id bigint generated always as identity primary key, stream_id uuid references public.radio_streams on delete cascade, reporter_id uuid references public.profiles on delete set null, reason text, created_at timestamptz not null default now());
create table public.radio_playback_history (id bigint generated always as identity primary key, user_id uuid references public.profiles on delete cascade, stream_id uuid references public.radio_streams on delete cascade, created_at timestamptz not null default now());

-- Kur'an Öğren ilerlemesi (etkin) ve ekip uygulaması güncellemeleri (etkin)
create table public.learning_progress (user_id uuid references public.profiles on delete cascade, lesson_key text check (char_length(lesson_key)<=40), score smallint not null default 0 check (score between 0 and 100), updated_at timestamptz not null default now(), primary key (user_id, lesson_key));
create table public.staff_releases (code int primary key check (code > 0), version text not null, path text not null, notes text, created_at timestamptz not null default now());

-- Yabancı anahtar indeksleri + kilit
do $$ declare r record; begin
 for r in select c.conrelid::regclass::text t, a.attname col from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
   where c.contype='f' and c.connamespace='public'::regnamespace and cardinality(c.conkey)=1
   and not exists (select 1 from pg_index i where i.indrelid=c.conrelid and i.indkey[0]=c.conkey[1]) loop
   execute format('create index on %s (%I)', r.t, r.col); end loop;
 for r in select tablename t from pg_tables where schemaname='public' and not rowsecurity loop
   execute format('alter table public.%I enable row level security; revoke all on public.%I from anon, authenticated', r.t, r.t); end loop; end $$;
grant select, insert, update, delete on public.learning_progress to authenticated;
create policy a on public.learning_progress for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
grant select, insert, delete on public.staff_releases to authenticated;
create policy r on public.staff_releases for select to authenticated using ((select private.rank())>=1);
create policy i on public.staff_releases for insert to authenticated with check ((select private.rank())>=4);
create policy d on public.staff_releases for delete to authenticated using ((select private.rank())>=4);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('staff-apps','staff-apps',false,52428800,array['application/vnd.android.package-archive']) on conflict (id) do nothing;
create policy nur_apps_s on storage.objects for select to authenticated using (bucket_id='staff-apps' and (select private.rank())>=1);
create policy nur_apps_i on storage.objects for insert to authenticated with check (bucket_id='staff-apps' and (select private.rank())>=4);
create policy nur_apps_d on storage.objects for delete to authenticated using (bucket_id='staff-apps' and (select private.rank())>=4);
