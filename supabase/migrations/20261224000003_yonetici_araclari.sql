-- 1.2.0: yönetici bütün kanalları ve üyeleri görür, müdahale eder, hesap siler
create function public.staff_kanal_listesi() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.need_rank(3); return (select coalesce(jsonb_agg(x),'[]') from (
  select c.id,c.slug,c.name,c.code,c.description,c.logo_url,c.is_active,c.owner_id,p.display_name owner_name,private.listeners(c.id) listeners,
    s.id stream_id,s.title,s.mode,s.status,s.is_auto,s.started_at,c.fallback_url is not null yedek,
    (select count(*) from public.radio_messages m where m.channel_id=c.id and not m.is_deleted and m.created_at>now()-interval '24 hours') mesaj
  from public.radio_channels c left join public.profiles p on p.id=c.owner_id left join lateral (select (private.live_stream(c.id)).*) s on true
  order by (s.id is not null and not s.is_auto) desc, c.owner_id is not null, c.sort, c.created_at desc limit 500) x); end $$;

create function public.staff_kanal_sil(p_channel uuid) returns void language plpgsql security definer set search_path = '' as $$
declare n text; begin perform private.need_rank(3);
  delete from public.radio_channels where id=p_channel and owner_id is not null returning name into n;
  if n is null then raise exception 'YETKI_YOK'; end if; perform private.log('kanal_silindi', p_channel::text, jsonb_build_object('ad',n)); end $$;

create function public.staff_uyeler(p_search text default '', p_filter text default 'hepsi', p_offset int default 0) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.need_rank(3); return (with u as (
    select p.id,p.display_name,p.avatar_url,p.created_at,a.email,a.last_sign_in_at,a.email_confirmed_at is not null confirmed,r.role,sa.user_id is not null applied,b.user_id is not null banned,c.name channel_name
    from public.profiles p join auth.users a on a.id=p.id left join public.user_roles r on r.user_id=p.id left join public.staff_applications sa on sa.user_id=p.id
      left join public.user_bans b on b.user_id=p.id left join public.radio_channels c on c.owner_id=p.id
    where (coalesce(trim(p_search),'')='' or position(lower(trim(p_search)) in lower(p.display_name||' '||coalesce(p.username,'')||' '||coalesce(a.email,'')||' '||coalesce(c.name,'')))>0)
      and case p_filter when 'yeni' then p.created_at>now()-interval '7 days' when 'ekip' then r.role is not null or sa.user_id is not null when 'engelli' then b.user_id is not null else true end)
  select jsonb_build_object('total',(select count(*) from u),'rows',coalesce((select jsonb_agg(x) from (select * from u order by applied desc, created_at desc, id limit 50 offset greatest(p_offset,0)) x),'[]'))); end $$;

create function public.staff_uye(p_user uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.need_rank(3); return (select to_jsonb(x) from (
  select p.id,p.display_name,p.username,p.avatar_url,p.created_at,a.email,a.last_sign_in_at,a.email_confirmed_at is not null confirmed,r.role,sa.user_id is not null applied,sa.note application,b.user_id is not null banned,
    coalesce((select jsonb_agg(m.channel_id) from public.radio_moderators m where m.user_id=p.id),'[]') channels,
    (select jsonb_build_object('id',c.id,'name',c.name,'is_active',c.is_active,'live',(private.live_stream(c.id)).id is not null) from public.radio_channels c where c.owner_id=p.id) kanal,
    (select count(*) from public.radio_messages m where m.user_id=p.id and not m.is_deleted) mesaj_sayisi,
    coalesce((select jsonb_agg(y) from (select m.id,m.body,m.created_at,c.name kanal from public.radio_messages m join public.radio_channels c on c.id=m.channel_id where m.user_id=p.id and not m.is_deleted order by m.id desc limit 30) y),'[]') mesajlar
  from public.profiles p join auth.users a on a.id=p.id left join public.user_roles r on r.user_id=p.id left join public.staff_applications sa on sa.user_id=p.id left join public.user_bans b on b.user_id=p.id where p.id=p_user) x); end $$;

create function public.staff_mesajlari_sil(p_user uuid) returns int language plpgsql security definer set search_path = '' as $$
declare n int; begin perform private.can_manage(p_user);
  update public.radio_messages set is_deleted=true, body='' where user_id=p_user and not is_deleted; get diagnostics n = row_count;
  perform private.log('uye_mesajlari_silindi', p_user::text, jsonb_build_object('adet',n)); return n; end $$;

-- Hesabı, kanalını, mesajlarını, dualarını siler. Depodan silinecek kişisel ses dosyalarının yollarını döndürür.
create function public.staff_hesap_sil(p_user uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare n text; f jsonb; begin perform private.can_manage(p_user);
  select display_name into n from public.profiles where id=p_user; if n is null then raise exception 'UYE_YOK'; end if;
  with d as (delete from public.radio_tracks where uploaded_by=p_user and not shared returning path) select coalesce(jsonb_agg(path) filter (where path not like 'https://%'),'[]') into f from d;
  delete from auth.users where id=p_user;
  perform private.log('uye_silindi', p_user::text, jsonb_build_object('ad',n)); return f; end $$;

create policy nur_av_ekip_s on storage.objects for select to authenticated using (bucket_id='avatars' and (select private.rank())>=3);
create policy nur_av_ekip_d on storage.objects for delete to authenticated using (bucket_id='avatars' and (select private.rank())>=3);
revoke execute on function public.staff_kanal_listesi(), public.staff_kanal_sil(uuid), public.staff_uyeler(text,text,int), public.staff_uye(uuid), public.staff_mesajlari_sil(uuid), public.staff_hesap_sil(uuid) from public, anon;
grant execute on function public.staff_kanal_listesi(), public.staff_kanal_sil(uuid), public.staff_uyeler(text,text,int), public.staff_uye(uuid), public.staff_mesajlari_sil(uuid), public.staff_hesap_sil(uuid) to authenticated;
