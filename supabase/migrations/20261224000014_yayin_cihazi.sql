-- Yayını hangi cihazın beslediği. Aynı hesap iki cihazda açıkken yayını son başlatan ya da "Buradan sürdür" diyen cihaz sürer, öbürünün sesi kabul edilmez.
-- Cihaz, giriş oturumundan tanınır; uygulamanın güncellenmesi gerekmez.
create table private.yayinci (stream_id uuid primary key references public.radio_streams(id) on delete cascade, oturum text not null);
alter table private.yayinci enable row level security;
-- stream_mode('mic') her başlayışta ve devralmada last_segment_at alanını yeniler
create function private.yayinci_sec() returns trigger language plpgsql security definer set search_path = '' as $$
declare o text := auth.jwt()->>'session_id'; begin
  if o is not null then insert into private.yayinci(stream_id, oturum) values (new.id, o) on conflict (stream_id) do update set oturum = excluded.oturum; end if;
  return null; end $$;
create trigger yayinci_sec after update of last_segment_at on public.radio_streams for each row when (new.mode = 'mic' and new.status = 'live') execute function private.yayinci_sec();
create or replace function private.tek_yayinci() returns trigger language plpgsql set search_path = '' as $$
declare o text := auth.jwt()->>'session_id'; begin
  if new.seq < (select max(s.seq) from public.radio_segments s where s.stream_id = new.stream_id) - 40
    or (o is not null and exists (select 1 from private.yayinci y where y.stream_id = new.stream_id and y.oturum <> o)) then raise exception 'YAYIN_BITTI: BASKA_CIHAZ'; end if;
  return new; end $$;
