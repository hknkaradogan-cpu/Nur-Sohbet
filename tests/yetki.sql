-- Yetki ve gizlilik sınamaları: her satır başarısız olursa betik durur.
\set ON_ERROR_STOP on
create schema t; grant usage on schema t to public;
create function t.fails(q text, want text) returns void language plpgsql as $$ begin
  begin execute q; exception when others then if sqlerrm ilike '%'||want||'%' then return; end if; raise exception 'BEKLENMEDIK: % (%)', sqlerrm, q; end;
  raise exception 'ENGELLENMELIYDI: %', q; end $$;
create function t.ok(b boolean, m text) returns void language plpgsql as $$ begin if b is not true then raise exception 'HATA: %', m; end if; raise notice 'ok  %', m; end $$;
create function t.su(u text) returns void language sql as $$ select set_config('request.uid', u, false) $$;
grant execute on all functions in schema t to public;
insert into private.admin_bootstrap values ('patron@test');
insert into auth.users(id,email,raw_user_meta_data) values ('00000000-0000-0000-0000-000000000001','Patron@test','{"display_name":"Patron"}'),
 ('00000000-0000-0000-0000-000000000002','ali@test','{"display_name":"Ali","role":"superadmin"}'),('00000000-0000-0000-0000-000000000003','dj@test','{"full_name":"Dj Veli"}');
select t.ok(not exists(select 1 from public.user_roles),'onaysız e-posta yönetici olmaz');
update auth.users set email_confirmed_at=now();
select t.ok((select count(*)=1 from public.user_roles where role='superadmin'),'yalnızca tanımlı e-posta süper yönetici');
\set ali '''00000000-0000-0000-0000-000000000002'''
\set dj '''00000000-0000-0000-0000-000000000003'''
\set patron '''00000000-0000-0000-0000-000000000001'''
select id as nur from public.radio_channels where slug='nur-fm' \gset
select id as kuran from public.radio_channels where slug='kuran-radyo' \gset
-- MİSAFİR
set role anon; select t.su('');
select t.ok(jsonb_array_length(public.radio_now()->'channels')=7,'misafir 7 kanalı görür');
select t.ok(public.radio_ping(:'nur',gen_random_uuid())=1,'misafir dinleyici sayılır');
select t.ok((select count(*)>15 from public.daily_content),'misafir günlük içeriği okur');
select t.fails(format('select public.radio_send(%L,%L)',:'nur','selam'),'permission denied');
select t.fails('select * from public.profiles','permission denied');
select t.fails('select * from public.dua_requests','permission denied');
select t.fails('select * from public.messages','permission denied');
-- NORMAL ÜYE
set role authenticated; select t.su(:ali);
select t.fails('insert into public.user_roles(user_id,role) values (''00000000-0000-0000-0000-000000000002'',''superadmin'')','permission denied');
select t.fails('select public.staff_set_role(''00000000-0000-0000-0000-000000000002'',''admin'')','KENDI_HESABIN');
select t.fails('select public.staff_set_role(''00000000-0000-0000-0000-000000000003'',''admin'')','YETKI_YOK');
select t.fails('select public.staff_duas()','YETKI_YOK'); select t.fails('select public.staff_users()','YETKI_YOK');
select t.fails(format('select public.stream_start(%L,%L)',:'nur','Korsan'),'YETKI_YOK');
select t.fails('insert into public.radio_streams(channel_id,title) select id,''x'' from public.radio_channels','permission denied');
select t.fails('insert into storage.objects(bucket_id,name) values (''radio-library'',''00000000-0000-0000-0000-000000000002/a.mp3'')','row-level');
select t.fails('update public.profiles set id=gen_random_uuid()','permission denied');
update public.profiles set display_name='Hack' where id=:dj; 
select t.ok((select display_name='Dj Veli' from public.profiles where id=:dj),'başkasının profili değişmez');
select public.radio_send(:'nur','Selamün aleyküm','selam') as m \gset
select t.fails(format('select public.radio_send(%L,%L)',:'nur','Selamün aleyküm'),'COK_HIZLI');
select public.song_request(:'nur','Tala''al Bedru lütfen');
select public.dua_submit('Annem için dua eder misiniz','ailem',true,true,false) as d1 \gset
select public.dua_submit('Sınavım için dua bekliyorum','kendim',true,false,true) as d2 \gset
select t.ok((select count(*)=2 from public.dua_requests),'üye kendi dualarını görür');
-- BAŞKA ÜYE
select t.su(:dj);
select t.ok((select count(*)=0 from public.dua_requests),'başka üye duaları göremez');
select t.ok((select count(*)=0 from public.radio_requests),'başka üye istekleri göremez');
select public.staff_apply('DJ olmak istiyorum');
-- PATRON
select t.su(:patron);
select t.ok((select jsonb_agg(x->>'author_name')='["Anonim","Anonim"]' and not public.staff_duas()::text ~ '(Ali|000000000002)' from jsonb_array_elements(public.staff_duas()) x),'gizli isim ekibe hiç gitmez');
select t.fails(format('select public.staff_dua_action(%L,''read'')',:'d1'),'YAYIN_IZNI_YOK');
select t.fails(format('select public.staff_dua_action(%L,''wall'')',:'d1'),'DUVAR_IZNI_YOK');
select public.staff_dua_action(:'d2','wall'); select public.staff_dua_action(:'d2','read','NUR FM');
select public.staff_set_role(:dj,'operator',array[:'nur'::uuid]);
select t.fails('select public.staff_set_role(''00000000-0000-0000-0000-000000000003'',''superadmin'')','YETKI_YOK');
-- DJ
select t.su(:dj);
select t.fails(format('select public.stream_start(%L,%L)',:'kuran','Yetkisiz kanal'),'YETKI_YOK');
select t.fails('select public.staff_users()','YETKI_YOK');
insert into public.radio_tracks(title,path,duration_ms,rights_confirmed,uploaded_by) select 'P'||g, 'p'||g||'.mp3', 60000, true, :dj from generate_series(1,4) g;
select t.fails('insert into public.radio_tracks(title,path,duration_ms,rights_confirmed,uploaded_by) values (''x'',''x'',60000,false,''00000000-0000-0000-0000-000000000003'')','check constraint');
select public.stream_start(:'nur','Akşam Yayını','Veli',null,'music') as s \gset
select public.dj_play(:'s', array(select id from public.radio_tracks where title<>'P4' order by title));
reset role; update public.radio_streams set queue_at=now()-interval '70 seconds' where id=:'s'; set role authenticated;
select public.dj_add(:'s',(select id from public.radio_tracks where title='P4'),'next');
select t.ok((select string_agg(x->>'title',',' order by n)='P2,P4,P3' and max(queue_at) between now()-interval '11 seconds' and now()-interval '9 seconds' from public.radio_streams, jsonb_array_elements(queue) with ordinality z(x,n) where id=:'s'),'sıradakine ekle, çalan parça kesilmez');
select public.dj_edit(:'s','skip');
select t.ok((select queue->0->>'title'='P4' and now()-queue_at < interval '2 seconds' from public.radio_streams where id=:'s'),'sonraki parça');
select public.dj_edit(:'s','loop'); reset role; update public.radio_streams set queue_at=now()-interval '185 seconds' where id=:'s'; set role authenticated;
select public.dj_edit(:'s','skip');
select t.ok((select string_agg(x->>'title',',' order by n)='P4,P3' from public.radio_streams, jsonb_array_elements(queue) with ordinality z(x,n) where id=:'s'),'döngü başa sarar');
select public.stream_mode(:'s','mic'); select public.push_segment(:'s',g,4017,case when g<6 then 0 else 1 end) from generate_series(0,9) g;
select public.radio_playlist('nur-fm') as pl \gset
select t.ok(:'pl' like E'#EXTM3U%SEQUENCE:2\n#EXT-X-DISCONTINUITY-SEQUENCE:0%DISCONTINUITY\n#EXTINF:4.017%/9.aac\n','canlı liste');
select public.stream_mode(:'s','music'); select t.ok(public.radio_playlist('nur-fm') is null and (select now()-queue_at < interval '2 seconds' from public.radio_streams where id=:'s'),'mikrofondan müziğe dönüş');
select public.radio_moderate(:m,'mute'); select public.radio_moderate(:m,'delete');
select t.ok((select body='' and is_deleted from public.radio_messages where id=:m),'mesaj silindi');
select public.song_request_set((select min(id) from public.radio_requests),'queued');
select t.ok((select public.radio_now()->'channels'->0->'stream'->>'mode')='music' and public.radio_now()::text !~ 'uploaded_by','radio_now');
select t.su(:ali); select t.fails(format('select public.radio_send(%L,%L)',:'nur','tekrar'),'SUSTURULDUN');
select t.fails(format('select public.stream_end(%L)',:'s'),'YETKI_YOK');
select t.ok((select count(*)=2 from public.notifications),'üyeye bildirim gitti');
select t.ok((select author_name='Anonim' from public.dua_wall_posts),'duvarda anonim');
select t.ok((public.dua_amen((select id from public.dua_wall_posts))->>'count')='1','amin');
select public.dua_consent(:'d2',true,false); select t.ok((select count(*)=0 from public.dua_wall_posts),'izin geri alınınca duvardan kalkar');
select t.su(:patron); select public.staff_ban(:ali,true,'deneme');
select t.su(:ali); select t.fails('select public.dua_submit(''deneme duası'',''kendim'',false,true,false)','HESAP_ENGELLI');
select public.delete_my_account(); reset role;
select t.ok(not exists(select 1 from auth.users where email='ali@test') and not exists(select 1 from public.dua_requests),'hesap ve duaları tamamen silindi');
select t.ok((select count(*)=0 from pg_tables where schemaname='public' and not rowsecurity),'tüm tablolarda RLS açık');
select count(*) tablo from pg_tables where schemaname='public';
