-- Telefon canlı yayını arkada yarıda keserse nedeni (telefon modeli, kesinti süresi, pil izni) buraya yazılır.
-- Yalnızca yayın yapanın kendi uygulaması yazar, uygulamalardan okunamaz, otuz gün sonra silinir.
create table private.yayin_tani (
  id bigint generated always as identity primary key, user_id uuid not null references auth.users on delete cascade,
  olay text not null check (olay in ('dondu','telefon','coktu','kapatildi','bilinmiyor')), ms int not null default 0 check (ms >= 0),
  telefon text check (char_length(telefon) <= 60), android int, pil boolean, created_at timestamptz not null default now());
create index on private.yayin_tani (user_id, created_at desc);
create index on private.yayin_tani (created_at);
alter table private.yayin_tani enable row level security;
revoke all on private.yayin_tani from public, anon, authenticated;

create function public.yayin_tani(p_olay text, p_ms int default 0, p_telefon text default null, p_android int default null, p_pil boolean default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  delete from private.yayin_tani where created_at < now() - interval '30 days';
  if (select count(*) >= 40 from private.yayin_tani where user_id = auth.uid() and created_at > now() - interval '1 day') then return; end if;
  insert into private.yayin_tani(user_id, olay, ms, telefon, android, pil) values (auth.uid(), p_olay, greatest(0, least(coalesce(p_ms, 0), 86400000)), left(p_telefon, 60), p_android, p_pil);
end $$;
revoke all on function public.yayin_tani(text, int, text, int, boolean) from public, anon;
grant execute on function public.yayin_tani(text, int, text, int, boolean) to authenticated;
