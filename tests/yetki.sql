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
insert into public.radio_tracks(title,path,duration_ms,rights_confirmed,uploaded_by) select 'P'||g, :dj||'/p'||g||'.mp3', 60000, true, :dj from generate_series(1,4) g;
select t.fails('insert into public.radio_tracks(title,path,duration_ms,rights_confirmed,uploaded_by) values (''x'',''00000000-0000-0000-0000-000000000003/x'',60000,false,''00000000-0000-0000-0000-000000000003'')','check constraint');
select public.stream_start(:'nur','Akşam Yayını','Veli',null,'music') as s \gset
select public.dj_play(:'s', array(select id from public.radio_tracks where title in ('P1','P2','P3') order by title));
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
select t.ok(:'pl' like E'#EXTM3U%TARGETDURATION:4\n#EXT-X-MEDIA-SEQUENCE:4\n#EXT-X-DISCONTINUITY-SEQUENCE:0%DISCONTINUITY\n#EXTINF:4.017%/9.aac\n','canlı liste');
reset role; update public.radio_segments set created_at=now()-interval '61 seconds' where stream_id=:'s'; select t.ok(public.radio_playlist('nur-fm') like E'#EXTM3U%SEQUENCE:0\n#EXT-X-ENDLIST\n','bir dakika ses gelmeyince oynatıcıya yayın bitti denir');
update public.radio_segments set created_at=now() where stream_id=:'s' and seq=9; select t.ok(public.radio_playlist('nur-fm')=:'pl','ses yeniden gelince liste kaldığı yerden sürer'); set role authenticated;
select public.stream_mode(:'s','music'); select t.ok(public.radio_playlist('nur-fm') like '%#EXT-X-ENDLIST%' and public.radio_playlist('nur-fm') not like '%EXTINF%' and (select now()-queue_at < interval '2 seconds' from public.radio_streams where id=:'s'),'mikrofondan müziğe dönüş');
select t.ok(public.radio_playlist('boyle-kanal-yok') is null,'olmayan kanalın ses listesi yok');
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
-- ÜYE KANALLARI VE İSTEK RADYOSU
insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values ('00000000-0000-0000-0000-0000000000a1','elif@test','{"display_name":"Elif"}',now()),('00000000-0000-0000-0000-0000000000a2','can@test','{"display_name":"Can"}',now());
\set elif '''00000000-0000-0000-0000-0000000000a1'''
\set can '''00000000-0000-0000-0000-0000000000a2'''
set role authenticated; select t.su(:elif);
select t.fails('insert into storage.objects(bucket_id,name) values (''radio-library'',''00000000-0000-0000-0000-0000000000a1/a.mp3'')','row-level');
select t.fails('select public.kanal_kaydet(''NUR FM Resmi'')','AD_YASAK');
select public.kanal_kaydet('Elif''in Gönül Sohbeti','İlahi ve sohbet') as kn \gset
select t.ok(public.kanal_kaydet('Elif ile Gönül Sohbeti','İlahi ve sohbet')=:'kn','üye tek kanal kurar, ikinci kayıt düzenler');
insert into storage.objects(bucket_id,name) values ('radio-library','00000000-0000-0000-0000-0000000000a1/a.mp3');
select t.fails('insert into storage.objects(bucket_id,name) values (''radio-library'',''00000000-0000-0000-0000-0000000000a2/a.mp3'')','row-level');
insert into public.radio_tracks(title,path,duration_ms,rights_confirmed,uploaded_by) values ('Elif ilahi','00000000-0000-0000-0000-0000000000a1/a.mp3',60000,true,:elif) returning id as et \gset
select t.fails('insert into public.radio_tracks(title,path,duration_ms,rights_confirmed,uploaded_by,shared) values (''x'',''00000000-0000-0000-0000-0000000000a1/b.mp3'',60000,true,''00000000-0000-0000-0000-0000000000a1'',true)','row-level');
select t.fails(format('update public.radio_tracks set shared=true where id=%L',:'et'),'row-level');
select t.fails(format('select public.stream_start(%L,%L)',:'nur','Korsan'),'YETKI_YOK');
select t.su(:can); select t.ok(public.kanal_takip(:'kn'),'kanal takip edildi');
select t.fails(format('select public.stream_start(%L,%L)',:'kn','Korsan'),'YETKI_YOK');
select t.ok((select count(*)=0 from public.radio_tracks where id=:'et'),'başkasının dosyası görünmez');
select t.su(:elif); select public.stream_start(:'kn','İlk yayın','Elif',null,'mic') as ks \gset
select t.ok(public.radio_playlist((select slug from public.radio_channels where id=:'kn')) is null,'yayın yeni açıldı, ilk ses yolda: uygulama yeniden dener');
select public.push_segment(:'ks',g,4017,0) from generate_series(0,3) g; select t.ok(public.radio_playlist((select slug from public.radio_channels where id=:'kn')) like '#EXTM3U%EXTINF%','üye mikrofonla yayında');
select public.dj_play(:'ks',array[:'et'::uuid],true); select t.ok((select mode='music' from public.radio_streams where id=:'ks'),'üye kendi MP3 dosyasını çalar');
select t.su(:can); select t.ok((select count(*)=1 and bool_and(data->>'kanal'=:'kn') from public.notifications where type='kanal'),'takipçiye yayın bildirimi kanalı açar');
select t.fails(format('select public.stream_end(%L)',:'ks'),'YETKI_YOK'); select public.radio_send(:'kn','Hayırlı yayınlar') as km \gset
select public.radio_send(:'nur','Nur mesajı') as nm \gset
select t.su(:elif); select public.radio_moderate(:km,'delete'); select t.ok((select is_deleted from public.radio_messages where id=:km),'kanal sahibi mesaj siler');
select t.fails(format('select public.radio_moderate(%s,''delete'')',:'nm'),'YETKI_YOK');
select t.fails('select public.staff_duas()','YETKI_YOK');
set role anon; select t.su(''); select t.ok((select public.kanallar()->0->>'name')='Elif ile Gönül Sohbeti' and (public.kanallar()->0->>'live')::boolean,'misafir üye kanalını canlı görür');
select t.ok(jsonb_array_length(public.radio_now()->'channels')=7 and jsonb_array_length(public.radio_now(:'kn')->'channels')=8,'üye kanalı resmi radyo listesine karışmaz');
select t.ok(jsonb_array_length(public.kanallar((select code from public.radio_channels where id=:'kn')))=1,'kanal kodu ile bulunur');
reset role; select id as il from public.radio_channels where slug='ilahi-radyo' \gset
set role authenticated; select t.su(:patron);
insert into public.radio_tracks(title,path,duration_ms,rights_confirmed,uploaded_by,category,shared) select 'İ'||g, '00000000-0000-0000-0000-000000000001/i'||g||'.mp3', 60000, true, :patron,'ilahi',true from generate_series(1,20) g;
select t.ok((select is_auto and jsonb_array_length(queue)=20 from public.radio_streams where channel_id=:'il' and status='live'),'ortak ilahi yüklenince istek radyosu kendiliğinden başlar');
select t.ok(jsonb_array_length(jsonb_path_query_first(public.radio_now(),'$.channels[*] ? (@.slug=="ilahi-radyo").stream.queue'))=12,'dinleyiciye kısa sıra gider');
select t.su(:can); select (queue->10->>'id') as w1, (queue->0->>'id') as w0, (queue->15->>'id') as w2 from public.radio_streams where channel_id=:'il' and status='live' \gset
select t.ok(public.istek_cal(:'il',:'w1')=1,'istek hemen sıradaki olur'); select t.fails(format('select public.istek_cal(%L,%L)',:'il',:'w0'),'SIMDI_CALIYOR'); select t.fails(format('select public.istek_cal(%L,%L)',:'il',:'w1'),'ZATEN_SIRADA');
select t.ok(public.istek_cal(:'il',:'w2')=2 and (select queue->1->>'by'='Can' and jsonb_array_length(queue)=20 from public.radio_streams where channel_id=:'il' and status='live'),'ikinci istek arkasına girer, parça çoğalmaz');
select t.fails(format('select public.istek_cal(%L,%L)',:'il',:'et'),'PARCA_YOK');
select t.su(:patron); select public.stream_start(:'il','DJ yayında',null,null,'music') as dj2 \gset
select t.su(:can); select t.ok(public.istek_cal(:'il',:'w0')=0,'DJ varken istek DJ masasına düşer'); select t.su(:patron); select public.stream_end(:'dj2');
select t.ok((select is_auto from public.radio_streams where channel_id=:'il' and status='live'),'DJ bitirince istek radyosu geri gelir');
delete from public.radio_tracks where id=(select (queue->0->>'id')::uuid from public.radio_streams where channel_id=:'il' and status='live'); select t.ok((select jsonb_array_length(queue)=19 from public.radio_streams where channel_id=:'il' and status='live'),'silinen parça sıradan çıkar');
select t.su(:can); select public.report_create('channel',:'kn','Uygunsuz içerik'); select t.su(:patron); select public.report_resolve((select max(id) from public.reports),true);
select t.ok(jsonb_array_length(public.kanallar())=0,'şikâyetle kanal kapanır'); select t.su(:elif); select t.fails(format('select public.stream_start(%L,%L)',:'kn','Tekrar'),'YETKI_YOK'); reset role;
-- YÖNETİCİ ARAÇLARI
set role authenticated; select t.su(:patron); select public.staff_kanal(:'kn',true);
select t.su(:elif); select public.stream_start(:'kn','Yine yayında','Elif',null,'mic') as es \gset
select t.fails('select public.staff_kanal_listesi()','YETKI_YOK'); select t.fails('select public.staff_uyeler()','YETKI_YOK'); select t.fails(format('select public.staff_uye(%L)',:can),'YETKI_YOK');
select t.fails(format('select public.staff_hesap_sil(%L)',:can),'YETKI_YOK'); select t.fails(format('select public.staff_mesajlari_sil(%L)',:can),'YETKI_YOK'); select t.fails(format('select public.staff_kanal_sil(%L)',:'kn'),'YETKI_YOK');
select t.su(:dj); select t.fails(format('select public.staff_hesap_sil(%L)',:can),'YETKI_YOK'); select t.fails('select public.staff_uyeler()','YETKI_YOK');
select t.su(:patron);
select t.ok(jsonb_array_length(public.staff_kanal_listesi())=8 and exists(select 1 from jsonb_array_elements(public.staff_kanal_listesi()) x where x->>'owner_name'='Elif' and x->>'title'='Yine yayında'),'yönetici üye kanalını yayında görür');
select public.stream_end(:'es'); select t.ok((select status='ended' from public.radio_streams where id=:'es'),'yönetici üye yayınını keser');
select t.ok((public.staff_uyeler()->>'total')::int=4 and jsonb_array_length(public.staff_uyeler('elif')->'rows')=1 and (public.staff_uyeler('','ekip')->>'total')::int=2,'yönetici kayıtlı üyeleri görür');
select t.ok((public.staff_uye(:can)->>'mesaj_sayisi')::int=1 and public.staff_uye(:can)->'mesajlar'->0->>'body'='Nur mesajı','üye ayrıntısında mesajları görünür');
select t.ok(public.staff_mesajlari_sil(:can)=1,'mesaj sayısı döner'); select t.ok((select body='' and is_deleted from public.radio_messages where id=:nm),'üyenin bütün mesajları silinir');
select t.fails(format('select public.staff_hesap_sil(%L)',:patron),'KENDI_HESABIN');
select t.ok(public.staff_hesap_sil(:elif) ? '00000000-0000-0000-0000-0000000000a1/a.mp3','silinecek ses dosyaları bildirilir');
reset role; select t.ok(not exists(select 1 from auth.users where id=:elif) and not exists(select 1 from public.profiles where id=:elif) and not exists(select 1 from public.radio_channels where id=:'kn') and not exists(select 1 from public.radio_tracks where id=:'et'),'hesap, kanal ve dosyalar silindi');
select t.ok(exists(select 1 from public.audit_logs where action='uye_silindi' and actor_id=:patron),'silme kayda geçti');
set role anon; select t.su(''); select t.fails('select public.staff_uyeler()','permission denied'); reset role;
-- YÖNETİCİYE HABER
delete from public.notifications;
insert into auth.users(id,email,raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000b1','zey@test','{"display_name":"Zeynep"}');
select t.ok(not exists(select 1 from public.notifications),'e-postası doğrulanmamış kişi için haber gitmez');
update auth.users set email_confirmed_at=now() where email='zey@test'; update auth.users set email_confirmed_at=now() where email='zey@test';
select t.ok((select count(*)=1 and bool_and(user_id=:patron and title='Yeni üye: Zeynep' and data->>'uye'='00000000-0000-0000-0000-0000000000b1') from public.notifications),'yeni üye yöneticiye bir kez haber verilir');
\set zey '''00000000-0000-0000-0000-0000000000b1'''
set role authenticated; select t.su(:zey); select public.kanal_kaydet('Zeynep ile Sabah') as zk \gset
select public.kanal_kaydet('Zeynep ile Sabah Sohbeti'); select public.stream_start(:'zk','Sabah yayını',null,null,'mic') as zs \gset
select public.stream_end(:'zs'); select public.stream_start(:'zk','Sabah yayını 2',null,null,'mic');
select t.ok(not exists(select 1 from public.notifications),'üye ekip haberlerini göremez');
select t.fails('select public.staff_kanal_ara()','YETKI_YOK');
select t.su(:dj); select t.ok(not exists(select 1 from public.notifications where type like 'ekip%'),'DJ yönetici haberlerini görmez');
select t.su(:patron); select t.ok((select string_agg(title,'|' order by id)='Yeni üye: Zeynep|Yeni kanal: Zeynep ile Sabah|Zeynep ile Sabah Sohbeti yayına başladı' from public.notifications),'yeni kanal ve yayın haberi gelir, arka arkaya açılışta çoğalmaz');
select t.ok(public.staff_kanal_ara('zeynep')->'rows'->0->>'title'='Sabah yayını 2' and (public.staff_kanal_ara('','canli')->>'total')::int=(public.staff_kanal_ara()->>'canli')::int and jsonb_array_length(public.staff_kanal_ara(p_id => :'zk')->'rows')=1,'yönetici kanal arar');
select public.stream_start(:'nur','Kendi yayınım',null,null,'music'); select t.ok((select count(*)=3 from public.notifications),'yöneticinin kendi yayını için haber gitmez');
reset role; alter table public.notifications add constraint gecici check (type<>'ekip_uye') not valid;
insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values ('00000000-0000-0000-0000-0000000000b2','hata@test','{"display_name":"Hatalı"}',now()); alter table public.notifications drop constraint gecici;
select t.ok(exists(select 1 from public.profiles where id='00000000-0000-0000-0000-0000000000b2'),'haber gönderilemese de üyelik tamamlanır');
delete from auth.users where email in ('zey@test','hata@test');
-- YAYIN STÜDYOSU: görsel, mikrofon durumu, katılımcı listesi
insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values ('00000000-0000-0000-0000-0000000000c1','naz@test','{"display_name":"Nazlı"}',now()),('00000000-0000-0000-0000-0000000000c2','cem@test','{"display_name":"Cem"}',now());
\set naz '''00000000-0000-0000-0000-0000000000c1'''
\set cem '''00000000-0000-0000-0000-0000000000c2'''
set role authenticated; select t.su(:cem); select t.fails('insert into storage.objects(bucket_id,name) values (''yayin-gorsel'',''00000000-0000-0000-0000-0000000000c2/foto-1.jpg'')','row-level');
select t.su(:naz); select public.kanal_kaydet('Nazlı ile Akşam') as nk \gset
insert into storage.objects(bucket_id,name) values ('yayin-gorsel','00000000-0000-0000-0000-0000000000c1/foto-1.jpg');
select t.fails('insert into storage.objects(bucket_id,name) values (''yayin-gorsel'',''00000000-0000-0000-0000-0000000000c2/foto-1.jpg'')','row-level');
select public.stream_start(:'nk','Akşam yayını',null,null,'mic') as ns \gset
select public.yayin_durum(:'ns',true,'Ney taksimi','hazir:cami-gece');
select t.ok((select mik_acik and calan='Ney taksimi' and gorsel='hazir:cami-gece' from public.radio_streams where id=:'ns'),'yayıncı görsel, parça ve mikrofon durumunu paylaşır');
select public.yayin_durum(:'ns',false); select t.ok((select not mik_acik and calan='Ney taksimi' and gorsel='hazir:cami-gece' from public.radio_streams where id=:'ns'),'yalnızca verilen alan değişir');
select public.yayin_durum(:'ns',p_gorsel => '00000000-0000-0000-0000-0000000000c1/foto-1.jpg'); select t.fails(format('select public.yayin_durum(%L,p_gorsel => %L)',:'ns','00000000-0000-0000-0000-0000000000c2/foto-1.jpg'),'GECERSIZ');
select t.fails(format('select public.yayin_durum(%L,p_gorsel => %L)',:'ns','https://kotu.site/a.jpg'),'GECERSIZ'); select t.fails(format('select public.yayin_durum(%L,p_gorsel => %L)',:'ns','javascript:alert(1)'),'check');
select t.su(:cem); select t.fails(format('select public.yayin_durum(%L,true)',:'ns'),'YETKI_YOK'); select t.fails(format('select public.dinleyenler(%L)',:'nk'),'YETKI_YOK');
select public.radio_ping_uye(:'nk','aaaaaaaa-0000-0000-0000-000000000001',false,false); select t.su(:dj); select public.radio_ping(:'nk','aaaaaaaa-0000-0000-0000-000000000002'); 
set role anon; select t.su(''); select public.radio_ping_uye(:'nk','aaaaaaaa-0000-0000-0000-000000000003',false,false); select t.fails(format('select public.yayin_durum(%L,true)',:'ns'),'permission denied'); select t.fails(format('select public.dinleyenler(%L)',:'nk'),'permission denied');
select t.ok(jsonb_path_query_first(public.radio_now(:'nk'),'$.channels[*] ? (@.owner_id != null).stream.gorsel')#>>'{}'='00000000-0000-0000-0000-0000000000c1/foto-1.jpg','dinleyici paylaşılan görseli alır');
set role authenticated; select t.su(:naz); select t.ok(public.dinleyenler(:'nk')->'uyeler' @> '[{"ad":"Cem"}]' and jsonb_array_length(public.dinleyenler(:'nk')->'uyeler')=1 and (public.dinleyenler(:'nk')->>'misafir')::int=2,'yayıncı katılımcı listesini görür, gizlenen kişi misafir sayılır');
select public.yayin_durum(:'ns',p_gorsel => '',p_calan => ''); select t.ok((select gorsel is null and calan is null from public.radio_streams where id=:'ns'),'görsel kaldırılır');
select t.su(:patron); select public.yayin_durum(:'ns',p_gorsel => 'hazir:kabe'); select t.ok((select gorsel='hazir:kabe' from public.radio_streams where id=:'ns'),'yönetici üye yayınının görseline karışabilir');
reset role; delete from auth.users where email in ('naz@test','cem@test');
-- 150 KANAL AYNI ANDA YAYINDA: herkes yalnızca kendi kanalını duyar
insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) select ('10000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid,'uye'||g||'@test',jsonb_build_object('display_name','Uye '||g),now() from generate_series(1,150) g;
create table t.k(g int primary key, uid uuid, ch uuid, st uuid); grant all on t.k to authenticated, anon; insert into t.k select g,('10000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid from generate_series(1,150) g;
set role authenticated;
do $$ declare r record; c uuid; s uuid; begin for r in select * from t.k order by g loop perform t.su(r.uid::text); c := public.kanal_kaydet('Kanal No '||r.g); s := public.stream_start(c,'Yayin '||r.g,null,null,'mic');
  for i in 0..9 loop perform public.push_segment(s,i,4000,0); end loop; update t.k set ch=c, st=s where g=r.g; end loop; end $$;
set role anon; select t.su('');
select t.ok((select count(*)=150 from t.k join lateral (select public.radio_playlist(('k-'||lower(x.code))) p from (select jsonb_path_query_first(public.radio_now(k.ch),'$.channels[*] ? (@.owner_id != null).code')#>>'{}' code) x) z on true where z.p like '%/'||k.st||'/9.aac%' and (select count(*) from regexp_matches(z.p,'\{BASE\}/([0-9a-f-]{36})/','g') m where m[1]<>k.st::text)=0),'150 kanalın her biri yalnızca kendi sesini verir');
select t.ok((select bool_and(jsonb_path_query_first(public.radio_now(ch),'$.channels[*] ? (@.owner_id != null).stream.title')#>>'{}'='Yayin '||g) from t.k),'dinleyici yalnızca girdiği kanalı alır');
select t.ok(jsonb_array_length(public.radio_now()->'channels')=7,'ana sayfaya üye kanalı gelmez');
select t.ok(jsonb_array_length(public.kanallar())=100 and jsonb_array_length(public.kanallar('',100))=50,'kanal listesi 100 üstünde devam eder');
set role authenticated; select t.su(:patron); select t.ok((public.staff_kanal_ara()->>'total')::int=157 and (public.staff_kanal_ara('','canli')->>'total')::int>=150 and jsonb_array_length(public.staff_kanal_ara('','uye',120)->'rows')=30,'yönetici sınırsız kanalı sayfa sayfa görür');
reset role; select t.ok((select count(*)=150 from public.radio_streams where status='live' and mode='mic' and title like 'Yayin %'),'150 yayın aynı anda açık');
update public.radio_segments set created_at=now()-interval '2 minutes' where stream_id=(select st from t.k where g=1); update public.radio_streams set last_segment_at=now()-interval '2 minutes', started_at=now()-interval '1 hour' where id=(select st from t.k where g=1);
select t.ok((private.live_stream((select ch from t.k where g=1))).id is null and (private.live_stream((select ch from t.k where g=2))).id is not null,'kopan yayın listeden düşer, diğerleri sürer');
\timing on
select jsonb_array_length(public.kanallar()) liste_suresi; select length(public.radio_now()::text) radyo_suresi; select t.su(:patron); select length(public.staff_kanal_ara()::text) yonetici_suresi;
\timing off
select t.ok((select count(*)=0 from pg_tables where schemaname='public' and not rowsecurity),'tüm tablolarda RLS açık');
select count(*) tablo from pg_tables where schemaname='public';
-- 1.5.0: ücretsiz hediye yalnızca listeden gönderilir
select t.fails(format('select public.radio_send(%L,%L,%L)',:'nur','100 TL','hediye'),'radio_messages_kind_check'); select public.radio_send(:'nur','Gül 🌹','hediye') as hd \gset
select t.ok((select kind='hediye' from public.radio_messages where id=:hd),'hediye sohbete düştü'); select public.radio_moderate(:hd,'delete'); select t.ok((select body='' and is_deleted from public.radio_messages where id=:hd),'hediye silinebiliyor');
-- 1.5.1: yayının telefonda neden kesildiği kaydı
set role authenticated; select t.su(:patron); select public.yayin_tani('dondu', 23000, 'Xiaomi Deneme', 35, false); select t.fails($$select public.yayin_tani('baska')$$,'yayin_tani_olay_check'); select t.fails($$select * from private.yayin_tani$$,'permission denied');
select public.yayin_tani('dondu') from generate_series(1,60); reset role; select t.ok((select count(*)=40 and max(ms)=23000 from private.yayin_tani),'kesinti kaydı yazılır, bir günde en çok 40');
update private.yayin_tani set created_at=now()-interval '31 days'; set role authenticated; select public.yayin_tani('coktu'); reset role; select t.ok((select count(*)=1 and max(olay)='coktu' from private.yayin_tani),'otuz günü geçen kesinti kayıtları silinir');
set role anon; select t.su(''); select t.fails($$select public.yayin_tani('dondu')$$,'permission denied'); reset role;
-- 1.5.2: bir saniyelik parçalar, canlı hattın yayıncı doğrulaması
set role authenticated; select t.su(:patron); select public.stream_start(:'nur','Gecikme','','','mic') as gs \gset
select public.push_segment(:'gs',g,998,0) from generate_series(5,40) g;
select t.ok((select x like E'#EXTM3U%TARGETDURATION:1\n#EXT-X-MEDIA-SEQUENCE:25\n%' and (select count(*)=16 from regexp_matches(x,'EXTINF','g')) from public.radio_playlist('nur-fm') x),'bir saniyelik parçalarla liste son 16 saniyeyi verir');
select t.ok(convert_from(public."radyo.m3u8"('nur-fm')::bytea,'UTF8') like E'#EXTM3U%\n/storage/v1/object/public/radio-live/%/40.aac\n' and current_setting('response.headers') like '%mpegurl%' and convert_from(public."radyo.m3u8"('nur-fm','android')::bytea,'UTF8') like E'%TARGETDURATION:1\n#EXT-X-SERVER-CONTROL:HOLD-BACK=2.0\n#EXT-X-MEDIA-SEQUENCE:25\n%' and convert_from(public."radyo.m3u8"('olmayan','web','x')::bytea,'UTF8')='Yayın yok' and current_setting('response.status')='404','ses listesinin ikinci adresi');
select t.ok(public.yayin_izni(:'gs') and public.radio_now()->'canli'->>'dilim'='1000' and public.radio_now()->'canli'->>'hat' is null,'yayıncı kendi yayını için hatta izinli, ayarlar sunucudan gelir');
select t.su(:ali); select t.ok(not public.yayin_izni(:'gs'),'üye başkasının yayınına hattan ses veremez'); reset role;
set role anon; select t.su(''); select t.fails(format('select public.yayin_izni(%L)',:'gs'),'permission denied'); reset role; set role authenticated; select t.su(:patron); select public.stream_end(:'gs'); select t.ok(not public.yayin_izni(:'gs'),'bitmiş yayın için izin yok'); reset role;
-- Aynı yayını iki cihaz birden besleyemez: sonradan devralan sürer, eskisi durur
set role authenticated; select t.su(:patron); select public.stream_start(:'nur','Tek cihaz','','','mic') as tc \gset
select public.push_segment(:'tc',g,4000,0) from generate_series(5,30) g; select public.stream_mode(:'tc','mic'); select public.push_segment(:'tc',958,4000,0);
select t.fails(format('select public.push_segment(%L,31,4000,0)',:'tc'),'YAYIN_BITTI'); select public.push_segment(:'tc',959,4000,0); select public.push_segment(:'tc',957,4000,0); reset role;
select t.ok((select count(*)=3 and min(seq)=957 from public.radio_segments where stream_id=:'tc'),'yayını devralan cihaz sürer, eskisi durdurulur'); set role authenticated; select t.su(:patron); select public.stream_end(:'tc'); reset role;
-- Numaralar birbirine yakınken de (bir saniyelik parçalar) yayını son devralan cihaz sürer
create function t.cihaz(x text) returns void language sql as $$ select set_config('request.jwt.claims', case when x is null then '' else jsonb_build_object('session_id',x)::text end, false) $$; grant execute on function t.cihaz(text) to authenticated;
set role authenticated; select t.su(:patron); select t.cihaz('bilgisayar'); select public.stream_start(:'nur','Cihaz','','','mic') as cz \gset
select public.stream_mode(:'cz','mic'); select public.push_segment(:'cz',g,998,0) from generate_series(5,20) g; select t.cihaz('telefon'); select t.fails(format('select public.push_segment(%L,22,998,0)',:'cz'),'BASKA_CIHAZ');
select public.stream_mode(:'cz','mic'); select public.push_segment(:'cz',g,998,0) from generate_series(24,26) g; select t.cihaz('bilgisayar'); select t.fails(format('select public.push_segment(%L,21,998,0)',:'cz'),'BASKA_CIHAZ'); select t.cihaz('telefon'); select public.push_segment(:'cz',27,998,0); reset role;
select t.ok((select array_agg(seq order by seq)=array[24,25,26,27] from public.radio_segments where stream_id=:'cz'),'iki cihazdan yalnızca yayını devralan ses verir'); set role authenticated; select t.su(:patron); select public.stream_end(:'cz'); select t.cihaz(null); reset role;
