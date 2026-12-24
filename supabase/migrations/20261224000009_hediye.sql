-- 1.5.0: sohbette ücretsiz hediye. Yalnızca listedeki hediyeler gönderilebilir; metin eski sürümlerde de okunur.
alter table public.radio_messages drop constraint radio_messages_kind_check;
alter table public.radio_messages add constraint radio_messages_kind_check check (kind in ('mesaj','selam','soru','konu','hediye') and (kind <> 'hediye' or is_deleted or body in ('Gül 🌹','Tesbih 📿','Kandil 🪔','Hilal 🌙','Dua 🤲','Kalp 💛')));
