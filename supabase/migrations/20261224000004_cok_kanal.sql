-- 1.2.0: aynı anda yüzlerce kanal. Mikrofon parçaları artık yayın satırını sürekli değiştirmez (her değişiklik telefonlara haber gider).
create or replace function private.live_stream(c uuid) returns public.radio_streams language sql stable security definer set search_path = '' as $$
  select s from public.radio_streams s where s.channel_id=c and s.status<>'ended' and not (s.mode='mic' and s.status='live'
    and greatest(s.last_segment_at, s.started_at, (select max(g.created_at) from public.radio_segments g where g.stream_id=s.id)) < now() - interval '90 seconds') limit 1 $$;
create or replace function public.push_segment(p_stream uuid, p_seq int, p_ms int, p_disc int) returns void language plpgsql security definer set search_path = '' as $$
declare r public.radio_streams; begin r := private.my_stream(p_stream);
  if r.mode <> 'mic' then return; end if;
  insert into public.radio_segments(stream_id, seq, ms, disc) values (p_stream, p_seq, p_ms, p_disc) on conflict do nothing;
  delete from public.radio_segments where stream_id=p_stream and seq < p_seq - 30;
  update public.radio_streams set last_segment_at=now() where id=p_stream and (last_segment_at is null or last_segment_at < now() - interval '5 minutes'); end $$;

-- Kanal listesi sayfa sayfa gelir; yayındakiler hep önde.
drop function public.kanallar(text);
create function public.kanallar(p_search text default '', p_offset int default 0) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]') from (select c.id, c.slug, c.code, c.name, c.description, c.logo_url, c.owner_id, p.display_name owner_name, private.listeners(c.id) listeners,
      s.id is not null live, s.title,
      (select count(*) from public.channel_follows f where f.channel_id=c.id) followers, exists(select 1 from public.channel_follows f where f.channel_id=c.id and f.user_id=auth.uid()) followed
    from public.radio_channels c join public.profiles p on p.id=c.owner_id left join lateral (select (private.live_stream(c.id)).*) s on true
    where c.is_active and (coalesce(trim(p_search),'')='' or c.code=upper(trim(p_search)) or position(lower(trim(p_search)) in lower(c.name||' '||coalesce(c.description,'')||' '||p.display_name))>0)
    order by live desc, listeners desc, followers desc, c.created_at desc, c.id limit 100 offset greatest(p_offset,0)) x $$;
revoke execute on function public.kanallar(text,int) from public; grant execute on function public.kanallar(text,int) to anon, authenticated;

-- Yönetici üye kanalını, baş yönetici kendi açtığı radyo kanalını da silebilir.
create or replace function public.staff_kanal_sil(p_channel uuid) returns void language plpgsql security definer set search_path = '' as $$
declare n text; begin perform private.need_rank(3);
  delete from public.radio_channels where id=p_channel and (owner_id is not null or private.rank()>=4) returning name into n;
  if n is null then raise exception 'YETKI_YOK'; end if; perform private.log('kanal_silindi', p_channel::text, jsonb_build_object('ad',n)); end $$;
