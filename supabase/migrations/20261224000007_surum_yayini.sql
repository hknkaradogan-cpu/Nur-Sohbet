-- Yönetici uygulamasının yeni sürümünü ekibe kapalı depoya koyan iş kuyruğu.
-- İşi yalnızca veritabanı yöneticisi ekler; "surum-al" fonksiyonu sıradaki işi yapar (indirir, özetini denetler, depoya koyar).
create table private.surum_isleri (
  id bigint generated always as identity primary key,
  url text not null check (url like 'https://raw.githubusercontent.com/hknkaradogan-cpu/Nur-Sohbet/%'),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  code int not null check (code > 0), version text not null, notes text,
  created_at timestamptz not null default now(), started_at timestamptz, done_at timestamptz, error text);
alter table private.surum_isleri enable row level security;
revoke all on private.surum_isleri from public, anon, authenticated;

create function public.surum_is_al() returns table(is_id bigint, url text, sha256 text, code int, version text, notes text)
language sql security definer set search_path = '' as $$
  update private.surum_isleri s set started_at = now(), error = null
  where s.id = (select i.id from private.surum_isleri i where i.done_at is null and i.created_at > now() - interval '1 day'
    and (i.started_at is null or i.error is not null or i.started_at < now() - interval '3 minutes') order by i.id limit 1 for update skip locked)
  returning s.id, s.url, s.sha256, s.code, s.version, s.notes $$;
create function public.surum_is_bitir(p_id bigint, p_error text) returns void
language sql security definer set search_path = '' as $$
  update private.surum_isleri set done_at = case when p_error is null then now() end, error = p_error where id = p_id $$;
revoke all on function public.surum_is_al(), public.surum_is_bitir(bigint, text) from public, anon, authenticated;
grant execute on function public.surum_is_al(), public.surum_is_bitir(bigint, text) to service_role;
grant select, insert, update, delete on public.staff_releases to service_role;
