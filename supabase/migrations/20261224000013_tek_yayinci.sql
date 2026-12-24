-- Bir yayını aynı anda tek cihaz besler. Yayın başka cihazda "Buradan sürdür" ile açılınca yeni cihazın parça numaraları ileriden başlar;
-- eski cihaz göndermeyi sürdürürse iki ses birbirine karışır ya da biri hiç duyulmaz. Geride kalan cihaz bu hatayla durur ve yayıncıya söyler.
create function private.tek_yayinci() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.seq < (select max(s.seq) from public.radio_segments s where s.stream_id = new.stream_id) - 40 then raise exception 'YAYIN_BITTI: BASKA_CIHAZ'; end if;
  return new; end $$;
create trigger tek_yayinci before insert on public.radio_segments for each row execute function private.tek_yayinci();
