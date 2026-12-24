# Nur Dini Sohbet

İslami radyo, sohbet, dua ve Kur'an öğrenme uygulaması. Tek kod tabanından iki ayrı uygulama üretilir:

| | Kimin için | Paket |
|---|---|---|
| **Nur Dini Sohbet** | Herkes: misafir ya da üye | `com.nursohbet.app` |
| **Nur Dini Sohbet Yönetici** | Yalnızca yayın ekibi | `com.nursohbet.studyo` |

Kullanıcı paketinde yönetim ekranı ve kodu yoktur. Asıl koruma sunucudadır: her işlem veritabanında yetki denetiminden geçer.

## Nasıl çalışır?
- **Yayın stüdyosu (konsol):** Telefonda gerçek bir ses mikseri çalışır (`modules/nur-mikser`, Kotlin). Müzik, mikrofon, uyarı, ortam ve efekt ayrı kanallarda işlenir, 44,1 kHz tek yayına karıştırılır, AAC olarak 4 saniyelik parçalarla sunucuya gider; dinleyici HLS ile dinler. Gecikme yaklaşık 12-20 saniyedir.
  - Mikrofon ve ortam kapalıyken kayıt cihazı hiç açılmaz; miksere mikrofon verisi ulaşamaz. Ortam yalnızca onayla açılır, hiçbir profille kendiliğinden gelmez.
  - Konuşunca müzik yumuşakça kısılır, susunca eski düzeyine döner. Göstergeler mikserin ölçtüğü gerçek tepe değerleridir.
  - İnternet 5 saniyeden uzun koparsa mikrofon kapatılır; bağlantı gelince yayın aynı ayarlarla sürer.
  - Müzik, Sohbet ve Kur'an profilleri, kalite ve favoriler telefonda saklanır. Kayıt, telefonun `Müzik / Nur Dini Sohbet` klasörüne gider.
  - Paylaşılan görsel, mikrofon durumu ve çalan parça `yayin_durum` ile dinleyicilere anında ulaşır. Hazır görseller `assets/gorsel`.
  - Telefondaki dosyalar yüklenmeden çalar. YouTube sesi miksere alınamaz, gömülü oynatıcıda ayrı açılır. Başka uygulamaların sesi yakalanmaz.
  - Bilgisayarda sade yayın masası açılır (dosya, Kur'an listesi, YouTube); mikser yalnızca Android uygulamasındadır.
- **Sunucudan çalan liste (“Telefon kapalıyken de çalsın”):** Sıra sunucuda tutulur (`radio_streams.queue`). Her telefon, sunucu saatine göre aynı parçayı aynı yerden çalar; DJ uygulamayı kapatsa da yayın sürer.
- **Üye kanalları:** Her üye bir kanal kurar, mikrofonla ve MP3 ile yayın yapar. Üye başına 50 MB, 40 dosya. Yönetim kanalı durdurabilir.
- **İstek radyosu:** İlahi Radyo, ortak arşivdeki ilahileri kendi kendine çalar; dinleyicinin seçtiği parça öne alınır.
- **Kur'an Radyo ve Kur'an Dinle:** mp3quran.net'in açık API'sindeki yayın ve kayıtlar.
- **Kur'an takibi:** Okunan ayet ok ve zeminle, okunan kelime parmak işaretiyle gösterilir; altında Türkçe meal vardır. Zamanlar `assets/takip`, üreten betik `scripts/takip-yaz.py`, ölçüm betikleri `veri` ve `veri2` dallarında.
- **Namaz vakitleri:** Telefonda hesaplanır (Diyanet yöntemi), ses çalmaz. Ezan için geliştiricinin [Namaz Vakti](https://hknkaradogan-cpu.github.io/Ezanvakti/) uygulaması tanıtılır; alttaki ince çubuk son sürümü indirip kurulumu açar (`src/shared/Reklam.tsx`).
- **Yöneticiye haber:** Yeni üye, yeni kanal ve üye yayını veritabanı tetikleyicisiyle ekibin bildirimlerine düşer. Uygulama açıkken anında, tamamen kapalıyken Android'in izin verdiği aralıkla (en az 15 dakika) gelir.
- **YouTube:** Yalnızca YouTube'un gömülü oynatıcısıyla açılır, sesi ayrıştırılmaz.
- **Dua istekleri:** “İsmimi gizle” seçilirse isim ekibe hiç gönderilmez. “Yayında okunabilir” izni yoksa sunucu “okundu” işlemini reddeder.

## Klasörler
`web-veri` yurt dışı şehir listeleri · `src/shared` ortak kod · `src/shared/studyo` yayın konsolu · `modules/nur-mikser` ses mikseri · `src/user` kullanıcı uygulaması · `src/admin` yönetici uygulaması · `supabase/migrations` veritabanı · `tests` ve `scripts` sınamalar

## Derleme
`main` dalına her gönderimde GitHub Actions iki APK'yı derler (`derle.yml`), sunucuyu ve Android emülatörünü uçtan uca sınar (`sinama.yml`). `dene*` dallarında hızlı sınama çalışır (`hizli.yml`); `konsol` bölümü sanal mikrofonla konuşma verip dinleyicinin duyduğu sesi ölçer. Sonuçlar **Releases** bölümünde taslak olarak durur.

Yerelde: `npm ci`, `npm test`, `bash scripts/db-test.sh`, `npm run user`, `npm run admin`.

**Güncelleme yayınlama:** `surum.json` içinde `code` ve `version` artırılır, yeni APK aynı anahtarla imzalanıp Releases'a konur, `url` güncellenir. Açık uygulamalar “Yeni güncelleme var” der.

## Kapasite (Supabase ücretsiz plan)
Belgelenen sınırlar değişebilir, güncel hâli için supabase.com/pricing sayfasına bakın.

| Yayın | Dinleyici başına saatlik veri |
|---|---|
| Konsol, 64 kbps (varsayılan) | yaklaşık 29 MB |
| Konsol, 96 kbps | yaklaşık 43 MB |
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
| Yayın görselleri, efekt ve uyarı sesleri | Kanal sahibinin görselleri; diğerleri bu uygulama için üretildi | |
| Simgeler, yazı tipleri | Phosphor; Cinzel, Figtree, Amiri Quran | MIT; OFL |
