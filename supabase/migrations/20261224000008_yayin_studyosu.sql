-- 1.4.0: yayın stüdyosu (DJ konsolu). Dinleyiciye giden görsel, mikrofon durumu, çalan parça ve katılımcı listesi.
alter table public.radio_streams
  add column gorsel text check (gorsel is null or gorsel ~ '^hazir:[a-z0-9-]{1,40}$' or gorsel ~ '^[0-9a-f-]{36}/[a-z0-9-]{4,60}\.(jpg|png|webp)$'),
  add column mik_acik boolean not null default false,
  add column calan text check (char_length(calan) <= 160);
alter table public.radio_listeners add column user_id uuid references public.profiles on delete cascade;
create index on public.radio_listeners (user_id);

-- Yayıncı (ya da yönetici) yayının görünen durumunu değiştirir. Verilmeyen alan olduğu gibi kalır; boş metin alanı temizler.
create function public.yayin_durum(p_stream uuid, p_mik boolean default null, p_calan text default null, p_gorsel text default null) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.my_stream(p_stream);
  if p_gorsel like '%/%' and split_part(p_gorsel,'/',1) <> auth.uid()::text then raise exception 'GECERSIZ'; end if;
  update public.radio_streams set mik_acik = coalesce(p_mik, mik_acik),
    calan = case when p_calan is null then calan else nullif(left(trim(p_calan),160),'') end,
    gorsel = case when p_gorsel is null then gorsel else nullif(p_gorsel,'') end where id = p_stream; end $$;

-- Dinleyici sayımı: üye girişi varsa ve kişi gizlenmek istemediyse adı yalnızca yayıncıya ve yönetime görünür.
-- Eski sürümler radio_ping'i kullanmayı sürdürür, orada herkes misafir sayılır.
create function public.radio_ping_uye(p_channel uuid, p_session uuid, p_leave boolean default false, p_gizli boolean default true) returns int language plpgsql security definer set search_path = '' as $$
declare n int; u uuid := case when p_gizli then null else auth.uid() end; begin
  if u is not null and not exists (select 1 from public.profiles where id=u) then u := null; end if;
  if p_leave then delete from public.radio_listeners where channel_id=p_channel and session_id=p_session;
  else insert into public.radio_listeners(channel_id, session_id, user_id) values (p_channel, p_session, u) on conflict (channel_id, session_id) do update set last_seen=now(), user_id=excluded.user_id; end if;
  n := private.listeners(p_channel);
  update public.radio_streams set peak_listeners=n where channel_id=p_channel and status<>'ended' and peak_listeners < n;
  return n; end $$;
create function public.dinleyenler(p_channel uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin if not private.can_mod(p_channel) then raise exception 'YETKI_YOK'; end if;
  return (with l as (select distinct on (coalesce(user_id::text, session_id::text)) user_id from public.radio_listeners where channel_id=p_channel and last_seen > now() - interval '80 seconds')
    select jsonb_build_object('toplam', private.listeners(p_channel), 'misafir', (select count(*) from l where user_id is null),
      'uyeler', coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'ad',p.display_name,'foto',p.avatar_url) order by p.display_name) from (select p.* from l join public.profiles p on p.id=l.user_id order by p.display_name limit 200) p),'[]'))); end $$;

-- Yayıncının kendi fotoğrafı: herkes görür, yalnızca açık kanalı olan üye ya da ekip kendi klasörüne koyar (en çok 40 dosya, 3 MB).
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('yayin-gorsel','yayin-gorsel',true,3145728,array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
create function private.gorsel_yukler() returns boolean language sql stable security definer set search_path = '' as $$
  select not private.banned() and (private.rank() >= 2 or exists (select 1 from public.radio_channels where owner_id=auth.uid() and is_active))
    and (select count(*) < 40 from storage.objects where bucket_id='yayin-gorsel' and name like auth.uid()::text||'/%') $$;
create policy nur_gorsel_i on storage.objects for insert to authenticated with check (bucket_id='yayin-gorsel' and (storage.foldername(name))[1]=(select auth.uid())::text and (select private.gorsel_yukler()));
create policy nur_gorsel_s on storage.objects for select to authenticated using (bucket_id='yayin-gorsel' and ((storage.foldername(name))[1]=(select auth.uid())::text or (select private.rank())>=3));
create policy nur_gorsel_d on storage.objects for delete to authenticated using (bucket_id='yayin-gorsel' and ((storage.foldername(name))[1]=(select auth.uid())::text or (select private.rank())>=3));

revoke execute on function private.gorsel_yukler() from public; grant execute on function private.gorsel_yukler() to authenticated;
revoke execute on function public.yayin_durum(uuid,boolean,text,text), public.dinleyenler(uuid), public.radio_ping_uye(uuid,uuid,boolean,boolean) from public, anon;
grant execute on function public.yayin_durum(uuid,boolean,text,text), public.dinleyenler(uuid) to authenticated;
grant execute on function public.radio_ping_uye(uuid,uuid,boolean,boolean) to anon, authenticated;
