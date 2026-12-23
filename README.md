# Nur Sohbet

İslami radyo, sohbet, dua ve Kur'an öğrenme uygulaması. Tek kod tabanından iki ayrı uygulama üretilir:

| | Kimin için | Paket |
|---|---|---|
| **Nur Sohbet** | Herkes: misafir ya da üye | `com.nursohbet.app` |
| **Nur Sohbet Yönetici** | Yalnızca yayın ekibi | `com.nursohbet.studyo` |

Kullanıcı paketinde yönetim ekranı ve kodu yoktur. Asıl koruma sunucudadır: her işlem veritabanında yetki denetiminden geçer.

## Nasıl çalışır?
- **Canlı mikrofon:** Yönetici uygulaması sesi kesintisiz AAC olarak kaydeder, 4 saniyelik parçalar hâlinde yükler. Dinleyici HLS ile dinler. Gecikme yaklaşık 10-20 saniyedir.
- **DJ:** Sıra sunucuda tutulur (`radio_streams.queue`). Her telefon, sunucu saatine göre aynı parçayı aynı yerden çalar; DJ uygulamayı kapatsa da yayın sürer.
- **YouTube:** Yalnızca YouTube'un gömülü oynatıcısıyla açılır, sesi ayrıştırılmaz.
- **Dua istekleri:** “İsmimi gizle” seçilirse isim ekibe hiç gönderilmez. “Yayında okunabilir” izni yoksa sunucu “okundu” işlemini reddeder.

## Klasörler
`src/shared` ortak kod · `src/user` kullanıcı uygulaması · `src/admin` yönetici uygulaması · `supabase/migrations` veritabanı · `tests` ve `scripts` sınamalar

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
Çalışan: üyelik, misafir, radyo, DJ masası, yayın sohbeti, ilahi isteği, dua merkezi, Dua Duvarı, namaz vakitleri, Kur'an okuma ve öğrenme, uygulama içi güncelleme, yönetim.
Tabloları hazır ama kilitli, henüz yapılmadı: sesli ve görüntülü odalar, sosyal paylaşım, özel mesaj, gruplar, kısa video, Nur Asistan, reklam ve premium, iOS paketi.

## Kaynaklar
Kur'an metni: [quran-json](https://github.com/risan/quran-json) (CC BY 4.0, Kur'an Ansiklopedisi) · Tilavet: everyayah.com, Mişari Raşid el-Afâsî · Simgeler: Phosphor (MIT) · Yazı tipleri: Cinzel, Figtree, Amiri Quran (OFL)
