-- Başlangıç kanalları ve günlük içerik. Ayet metinleri quran-json (Kur'an Ansiklopedisi, Osmanî hat) paketinden alınmıştır.
insert into public.radio_channels(slug,name,description,sort) values
('nur-fm','NUR FM','Ana dini radyo',10),
('kuran-radyo','Kur''an Radyo','Kur''an tilaveti',20),
('ilahi-radyo','İlahi Radyo','İlahiler ve manevi ezgiler',30),
('sohbet-radyo','Sohbet Radyo','Canlı dini sohbetler',40),
('hadis-radyo','Hadis Radyo','Hadisler ve açıklamaları',50),
('dua-zikir','Dua ve Zikir Radyo','Dualar ve zikirler',60),
('ozel-yayin','Özel Yayın','Özel gün ve program yayınları',70);
insert into public.daily_content(kind,arabic,body,source) values
('ayet','فَٱذۡكُرُونِيٓ أَذۡكُرۡكُمۡ وَٱشۡكُرُواْ لِي وَلَا تَكۡفُرُونِ','Öyleyse beni anın ki ben de sizi anayım. Bana şükredin, nankörlük etmeyin.','Bakara 152'),
('ayet','يَـٰٓأَيُّهَا ٱلَّذِينَ ءَامَنُواْ ٱسۡتَعِينُواْ بِٱلصَّبۡرِ وَٱلصَّلَوٰةِۚ إِنَّ ٱللَّهَ مَعَ ٱلصَّـٰبِرِينَ','Ey iman edenler! Sabır ve namazla yardım dileyin. Şüphesiz Allah sabredenlerle beraberdir.','Bakara 153'),
('ayet','فَإِنَّ مَعَ ٱلۡعُسۡرِ يُسۡرًا إِنَّ مَعَ ٱلۡعُسۡرِ يُسۡرٗا','Demek ki zorlukla beraber bir kolaylık vardır. Gerçekten zorlukla beraber bir kolaylık vardır.','İnşirâh 5-6'),
('ayet','ٱلَّذِينَ ءَامَنُواْ وَتَطۡمَئِنُّ قُلُوبُهُم بِذِكۡرِ ٱللَّهِۗ أَلَا بِذِكۡرِ ٱللَّهِ تَطۡمَئِنُّ ٱلۡقُلُوبُ','Onlar, iman edenler ve kalpleri Allah''ı anmakla huzur bulanlardır. Bilin ki kalpler ancak Allah''ı anmakla huzur bulur.','Ra''d 28'),
('ayet','وَإِذۡ تَأَذَّنَ رَبُّكُمۡ لَئِن شَكَرۡتُمۡ لَأَزِيدَنَّكُمۡۖ وَلَئِن كَفَرۡتُمۡ إِنَّ عَذَابِي لَشَدِيدٞ','Rabbiniz şöyle bildirmişti: Şükrederseniz size elbette daha fazlasını veririm; nankörlük ederseniz azabım gerçekten çetindir.','İbrâhîm 7'),
('ayet','وَلَقَدۡ خَلَقۡنَا ٱلۡإِنسَٰنَ وَنَعۡلَمُ مَا تُوَسۡوِسُ بِهِۦ نَفۡسُهُۥۖ وَنَحۡنُ أَقۡرَبُ إِلَيۡهِ مِنۡ حَبۡلِ ٱلۡوَرِيدِ','İnsanı biz yarattık ve nefsinin ona ne fısıldadığını biliriz. Biz ona şah damarından daha yakınız.','Kāf 16'),
('ayet','إِنَّمَا ٱلۡمُؤۡمِنُونَ إِخۡوَةٞ فَأَصۡلِحُواْ بَيۡنَ أَخَوَيۡكُمۡۚ وَٱتَّقُواْ ٱللَّهَ لَعَلَّكُمۡ تُرۡحَمُونَ','Müminler ancak kardeştirler. Öyleyse kardeşlerinizin arasını düzeltin ve Allah''a karşı gelmekten sakının ki size merhamet edilsin.','Hucurât 10'),
('ayet','وَلَا تَهِنُواْ وَلَا تَحۡزَنُواْ وَأَنتُمُ ٱلۡأَعۡلَوۡنَ إِن كُنتُم مُّؤۡمِنِينَ','Gevşemeyin, üzülmeyin. İnanmışsanız üstün olan sizsiniz.','Âl-i İmrân 139'),
('hadis',null,'Ameller niyetlere göredir.','Buhârî, Bed''ü''l-vahy, 1; Müslim, İmâre, 155'),
('hadis',null,'Sizin en hayırlınız, Kur''an''ı öğrenen ve öğretendir.','Buhârî, Fezâilü''l-Kur''ân, 21'),
('hadis',null,'Kolaylaştırın, zorlaştırmayın; müjdeleyin, nefret ettirmeyin.','Buhârî, İlim, 11; Müslim, Cihâd, 6'),
('hadis',null,'Müslüman, elinden ve dilinden Müslümanların güvende olduğu kimsedir.','Buhârî, Îmân, 4; Müslim, Îmân, 64'),
('hadis',null,'Hiçbiriniz, kendisi için istediğini kardeşi için de istemedikçe gerçek anlamda iman etmiş olmaz.','Buhârî, Îmân, 7; Müslim, Îmân, 71'),
('hadis',null,'Merhamet etmeyene merhamet olunmaz.','Buhârî, Edeb, 18; Müslim, Fezâil, 65'),
('hadis',null,'Temizlik imanın yarısıdır.','Müslim, Tahâret, 1'),
('dua','رَبَّنَآ ءَاتِنَا فِي ٱلدُّنۡيَا حَسَنَةٗ وَفِي ٱلۡأٓخِرَةِ حَسَنَةٗ وَقِنَا عَذَابَ ٱلنَّارِ','Rabbimiz! Bize dünyada da iyilik ver, ahirette de iyilik ver ve bizi ateş azabından koru.','Bakara 201'),
('dua','رَبِّ زِدۡنِي عِلۡمٗا','Rabbim! İlmimi artır.','Tâhâ 114'),
('dua','رَبَّنَا لَا تُزِغۡ قُلُوبَنَا بَعۡدَ إِذۡ هَدَيۡتَنَا وَهَبۡ لَنَا مِن لَّدُنكَ رَحۡمَةًۚ إِنَّكَ أَنتَ ٱلۡوَهَّابُ','Rabbimiz! Bizi doğru yola ilettikten sonra kalplerimizi eğriltme. Bize katından rahmet bağışla. Şüphesiz sen çok bağışlayansın.','Âl-i İmrân 8'),
('dua','رَبَّنَا ٱغۡفِرۡ لِي وَلِوَٰلِدَيَّ وَلِلۡمُؤۡمِنِينَ يَوۡمَ يَقُومُ ٱلۡحِسَابُ','Rabbimiz! Hesabın görüleceği gün beni, anamı babamı ve müminleri bağışla.','İbrâhîm 41'),
('dua','رَبَّنَا هَبۡ لَنَا مِنۡ أَزۡوَٰجِنَا وَذُرِّيَّـٰتِنَا قُرَّةَ أَعۡيُنٖ وَٱجۡعَلۡنَا لِلۡمُتَّقِينَ إِمَامًا','Rabbimiz! Bize gözümüzü aydınlatacak eşler ve çocuklar bağışla, bizi takva sahiplerine önder eyle.','Furkân 74'),
('dua','رَبَّنَا ظَلَمۡنَآ أَنفُسَنَا وَإِن لَّمۡ تَغۡفِرۡ لَنَا وَتَرۡحَمۡنَا لَنَكُونَنَّ مِنَ ٱلۡخَٰسِرِينَ','Rabbimiz! Biz kendimize zulmettik. Bizi bağışlamaz ve bize acımazsan elbette ziyana uğrayanlardan oluruz.','A''râf 23');
insert into public.app_settings(key,value) values ('home','{"duyuru":"","bolumler":["vakit","radyo","kisayol","ayet","hadis","dua","duvar"]}'),('kurallar','{"metin":"Saygılı dil kullanın. Siyasi tartışma, reklam ve kişisel bilgi paylaşımı yasaktır."}');
