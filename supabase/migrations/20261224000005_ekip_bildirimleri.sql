-- 1.3.0: yöneticiye haber (yeni üye, yeni kanal, yayın başladı) ve sınırsız kanal listesi
create function private.ekibe(p_type text, p_title text, p_body text, p_data jsonb) returns void language sql security definer set search_path = '' as $$
  insert into public.notifications(user_id,type,title,body,data)
  select r.user_id, p_type, left(p_title,120), left(p_body,200), p_data from public.user_roles r
  where r.role in ('admin','superadmin') and r.user_id is distinct from auth.uid() and not exists (select 1 from public.user_bans b where b.user_id=r.user_id) $$;
-- Haber gönderilemese bile üyelik, kanal ve yayın işlemi asla engellenmez.
create function private.haber_uye() returns trigger language plpgsql security definer set search_path = '' as $$
declare n text; begin
  if new.email_confirmed_at is null or (tg_op='UPDATE' and old.email_confirmed_at is not null) then return null; end if;
  select display_name into n from public.profiles where id=new.id;
  perform private.ekibe('ekip_uye', 'Yeni üye: '||coalesce(n,'İsimsiz'), 'Nur Sohbet''e katıldı.', jsonb_build_object('uye',new.id)); return null;
exception when others then return null; end $$;
create trigger yeni_uye_haberi after insert or update of email_confirmed_at on auth.users for each row execute function private.haber_uye();
create function private.haber_kanal() returns trigger language plpgsql security definer set search_path = '' as $$
declare n text; begin if new.owner_id is null then return null; end if; select display_name into n from public.profiles where id=new.owner_id;
  perform private.ekibe('ekip_kanal', 'Yeni kanal: '||new.name, coalesce(n,'Bir üye')||' kanal kurdu.', jsonb_build_object('kanal',new.id,'uye',new.owner_id)); return null;
exception when others then return null; end $$;
create trigger yeni_kanal_haberi after insert on public.radio_channels for each row execute function private.haber_kanal();
create index notif_yayin on public.notifications ((data->>'kanal'), created_at desc) where type='ekip_yayin';
create function private.haber_yayin() returns trigger language plpgsql security definer set search_path = '' as $$
declare c public.radio_channels; n text; begin select * into c from public.radio_channels where id=new.channel_id; if c.owner_id is null then return null; end if;
  if exists (select 1 from public.notifications x where x.type='ekip_yayin' and x.data->>'kanal'=c.id::text and x.created_at>now()-interval '10 minutes') then return null; end if;
  select display_name into n from public.profiles where id=c.owner_id;
  perform private.ekibe('ekip_yayin', c.name||' yayına başladı', coalesce(n,'Bir üye')||' · '||new.title, jsonb_build_object('kanal',c.id,'uye',c.owner_id)); return null;
exception when others then return null; end $$;
create trigger yayin_haberi after insert on public.radio_streams for each row execute function private.haber_yayin();
create function private.bildirim_temizle() returns void language sql security definer set search_path = '' as $$
  delete from public.notifications where created_at < now()-interval '60 days' $$;
select cron.schedule('nur-bildirim-temizlik','23 3 * * *','select private.bildirim_temizle()');

create function public.staff_kanal_ara(p_search text default '', p_filter text default 'hepsi', p_offset int default 0, p_id uuid default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.need_rank(3); return (with k as (
    select c.*, p.display_name owner_name, s.id stream_id, s.title, s.mode, s.status, s.is_auto, s.started_at, (s.id is not null and not s.is_auto) yayinda
    from public.radio_channels c left join public.profiles p on p.id=c.owner_id left join lateral (select (private.live_stream(c.id)).*) s on true
    where (p_id is null or c.id=p_id) and (coalesce(trim(p_search),'')='' or position(lower(trim(p_search)) in lower(c.name||' '||coalesce(p.display_name,'')||' '||coalesce(c.code,'')))>0)),
  f as (select * from k where case p_filter when 'canli' then yayinda when 'uye' then owner_id is not null when 'radyo' then owner_id is null when 'dur' then not is_active else true end),
  s as (select * from f order by yayinda desc, owner_id is not null, sort, created_at desc, id limit 60 offset greatest(p_offset,0))
  select jsonb_build_object('total',(select count(*) from f),'canli',(select count(*) from k where yayinda),'rows',coalesce((select jsonb_agg(jsonb_build_object('id',id,'slug',slug,'name',name,'code',code,'description',description,'logo_url',logo_url,'is_active',is_active,'owner_id',owner_id,'owner_name',owner_name,
    'stream_id',stream_id,'title',title,'mode',mode,'status',status,'is_auto',is_auto,'started_at',started_at,'yedek',fallback_url is not null,'listeners',private.listeners(id),
    'mesaj',(select count(*) from public.radio_messages m where m.channel_id=s.id and not m.is_deleted and m.created_at>now()-interval '24 hours')) order by yayinda desc, owner_id is not null, sort, created_at desc, id) from s),'[]'))); end $$;
revoke execute on function private.ekibe(text,text,text,jsonb), private.haber_uye(), private.haber_kanal(), private.haber_yayin(), private.bildirim_temizle() from public, anon, authenticated;
revoke execute on function public.staff_kanal_ara(text,text,int,uuid) from public, anon; grant execute on function public.staff_kanal_ara(text,text,int,uuid) to authenticated;
