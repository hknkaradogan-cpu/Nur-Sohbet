# Nur Dini Sohbet

İslami radyo, sohbet, dua ve Kur'an öğrenme uygulaması. Tek kod tabanından iki ayrı uygulama üretilir:

| | Kimin için | Paket |
|---|---|---|
| **Nur Dini Sohbet** | Herkes: misafir ya da üye | `com.nursohbet.app` |
| **Nur Dini Sohbet Yönetici** | Yalnızca yayın ekibi | `com.nursohbet.studyo` |

Kullanıcı paketinde yönetim ekranı ve kodu yoktur. Asıl koruma sunucudadır: her işlem veritabanında yetki denetiminden geçer.

## Nasıl çalışır?
- **Canlı mikrofon:** Yönetici uygulaması sesi kesintisiz AAC olarak kaydeder, 4 saniyelik parçalar hâlinde yükler. Dinleyici HLS ile dinler. Gecikme yaklaşık 10-20 saniyedir.
- **DJ:** Sıra sunucuda tutulur (`radio_streams.queue`). Her telefon, sunucu saatine göre aynı parçayı aynı yerden çalar; DJ uygulamayı kapatsa da yayın sürer.
- **Üye kanalları:** Her üye bir kanal kurar, mikrofonla ve MP3 ile yayın yapar. Üye başına 50 MB, 40 dosya. Yönetim kanalı durdurabilir.
- **İstek radyosu:** İlahi Radyo, ortak arşivdeki ilahileri kendi kendine çalar; dinleyicinin seçtiği parça öne alınır.
- **Kur'an Radyo ve Kur'an Dinle:** mp3quran.net'in açık API'sindeki yayın ve kayıtlar.
- **Kur'an takibi:** Okunan ayet ok ve zeminle, okunan kelime parmak işaretiyle gösterilir; altında Türkçe meal vardır. Zamanlar `assets/takip`, üreten betik `scripts/takip-yaz.py`, ölçüm betikleri `veri` ve `veri2` dallarında.
- **Namaz vakitleri:** Telefonda hesaplanır (Diyanet yöntemi), ses çalmaz. Ezan için geliştiricinin [Namaz Vakti](https://hknkaradogan-cpu.github.io/Ezanvakti/) uygulaması tanıtılır; alttaki ince çubuk son sürümü indirip kurulumu açar (`src/shared/Reklam.tsx`).
- **Yöneticiye haber:** Yeni üye, yeni kanal ve üye yayını veritabanı tetikleyicisiyle ekibin bildirimlerine düşer. Uygulama açıkken anında, tamamen kapalıyken Android'in izin verdiği aralıkla (en az 15 dakika) gelir.
- **YouTube:** Yalnızca YouTube'un gömülü oynatıcısıyla açılır, sesi ayrıştırılmaz.
- **Dua istekleri:** “İsmimi gizle” seçilirse isim ekibe hiç gönderilmez. “Yayında okunabilir” izni yoksa sunucu “okundu” işlemini reddeder.

## Klasörler
`web-veri` yurt dışı şehir listeleri · `src/shared` ortak kod · `src/user` kullanıcı uygulaması · `src/admin` yönetici uygulaması · `supabase/migrations` veritabanı · `tests` ve `scripts` sınamalar

## Derleme
`main` dalına her gönderimde GitHub Actions iki APK'yı derler (`derle.yml`), sunucuyu ve Android emülatörünü uçtan uca sınar (`sinama.yml`). Sonuçlar **Releases** bölümünde taslak olarak durur.

Yerelde: `npm ci`, `npm test`, `bash scripts/db-test.sh`, `npm run user`, `npm run admin`.

**Güncelleme yayınlama:** `surum.json` içinde `code` ve `version` artırılır, yeni APK aynı anahtarla imzalanıp Releases'a konur, `url` güncellenir. Açık uygulamalar “Yeni güncelleme var” der.

## Kapasite (Supabase ücretsiz plan)
Belgelenen sınırlar değişebilir, güncel hâli için supabase.com/pricing sayfasına bakın.

| Yayın | Dinleyici başına saatlik veri |
|---|---|
| Canlı mikrofon (48 kbps) | yaklaşık 22 MB |
| MP3 128 kbps | yaklaşık 58 MB |

## Durum
Çalışan: üyelik, misafir, radyo, yayın masası, üye sohbet kanalları (sayı sınırı yok), istek radyosu, Kur'an Dinle ve kelime kelime takip, meal, yayın sohbeti, ilahi isteği, dua merkezi, Dua Duvarı, namaz vakitleri, Kur'an öğrenme, uygulama içi güncelleme, yönetim, yönetici bildirimleri.
Tabloları hazır ama kilitli, henüz yapılmadı: sesli ve görüntülü odalar, sosyal paylaşım, özel mesaj, gruplar, kısa video, Nur Asistan, reklam ve premium, iOS paketi.

Google Play'e konursa: mağaza dışından APK kuran bölümler (uygulama içi güncelleme ve Namaz Vakti çubuğu) Play politikasına uymaz; güncelleme mağazaya, çubuk mağaza sayfasına bağlanmalıdır.

## Kaynaklar
| Ne | Kaynak | Lisans / koşul |
|---|---|---|
| Kur'an metni | [quran-json](https://github.com/risan/quran-json), Kur'an Ansiklopedisi | CC BY 4.0 |
| Türkçe meal | [QuranEnc.com](https://quranenc.com/tr/browse/turkish_shahin) `turkish_shahin` 1.0.1, Dr. Ali Özek ve arkadaşları, Rowad Tercüme Merkezi | Metin değiştirilmez, yayıncı ve sürüm belirtilir, yanında uygunsuz reklam gösterilmez |
| Tilavet, ayet zamanları | [mp3quran.net](https://mp3quran.net) | Kayıtların hakları okuyuculara ait |
| Kelime zamanları | [quran-align](https://github.com/cpfair/quran-align) verisinden türetildi | CC BY 4.0 |
| Şehir listeleri (`assets/yer`, `web-veri/yer`) | [countries-states-cities-database](https://github.com/dr5hn/countries-states-cities-database), düzeltilmiş ve kısaltılmış | ODbL 1.0 |
| Simgeler, yazı tipleri | Phosphor; Cinzel, Figtree, Amiri Quran | MIT; OFL |
