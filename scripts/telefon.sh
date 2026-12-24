#!/usr/bin/env bash
# Android emülatöründe iki uygulamayı da gerçekten çalıştırır.
set -uo pipefail; export PATH="$PATH:$HOME/.maestro/bin"; mkdir -p kanit; F=0
sql() { psql "$DB_URL" -Atc "$1"; }
shot() { adb exec-out screencap -p > "kanit/$1.png"; }
ak() { echo; echo "== $1"; maestro test -e PW="$TEST_PW" "tests/telefon/$1.yaml" || { F=1; echo "KALDI: $1"; shot "HATA-$1"; }; }
adb shell settings put global hide_error_dialogs 1; adb shell settings put secure anr_show_background 0; sleep 45
adb shell input keyevent KEYCODE_HOME; sleep 5
KUL=1; YON=1; case "${TARAF:-}" in user) YON=;; admin|konsol) KUL=;; esac # TARAF=user, admin ya da konsol: yalnızca o bölüm
[ -z "$KUL" ] || adb install -r user.apk || exit 1; [ -z "$YON" ] || adb install -r admin.apk || exit 1
for p in com.nursohbet.app com.nursohbet.studyo; do adb shell pm grant $p android.permission.POST_NOTIFICATIONS; adb shell pm grant $p android.permission.RECORD_AUDIO; done
ffmpeg -y -loglevel error -f lavfi -i sine=frequency=500:duration=300 -af volume=8dB -b:a 64k Telefon_Ilahisi.mp3; adb push Telefon_Ilahisi.mp3 /sdcard/Download/ >/dev/null; adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1; sleep 3
adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton; sleep 8; echo "tuş çubuğu: $(adb shell dumpsys window | tr -d "\r" | grep -m1 -oE "type=navigationBars frame=[^ ]*") kip $(adb shell settings get secure navigation_mode)" # üç tuşlu gezinme: alt boşluklar da sınansın
adb logcat -c
sql "insert into radio_tracks(title,artist,category,path,duration_ms,rights_confirmed,shared) select n||'. '||t,'Mişari Raşid el-Afâsî','kuran','https://cdn.mp3quran.net/audio/mishary-alafasy/r1/'||lpad(n::text,3,'0')||'.mp3',ms,true,true from (values (1,'Fâtiha',45000),(112,'İhlâs',21000)) v(n,t,ms) on conflict do nothing" >/dev/null
olc() { node --experimental-strip-types scripts/e2e.ts olc "$1" || F=1; }
if [ "${TARAF:-}" = konsol ]; then # yayın stüdyosunun sekiz denemesi: dinleyicinin duyduğu ses ölçülür
ak yonetici; sleep 18; olc muzik
( while :; do paplay --device=mik tests/ses/konusma.wav 2>/dev/null || sleep 1; done ) & KON=$!; sleep 17; olc mik-kapali
ak konus; sleep 18; olc konusurken; ak sus; sleep 20; olc konusma-bitti
ak ortam; sleep 18; olc ortam; ak acil; sleep 18; olc acil
ak profil; ak gorsel; adb shell content query --uri content://media/external/audio/media --projection _display_name:duration:relative_path:_size | grep -a "Nur Dini" || { echo "KALDI: kayıt dosyası"; F=1; }
ak konus; adb shell svc wifi disable; adb shell svc data disable; ak koptu; adb shell svc wifi enable; adb shell svc data enable; ak geldi; sleep 20; olc baglanti-geldi
A=$(sql 'select coalesce(max(seq),0) from radio_segments'); adb shell input keyevent KEYCODE_HOME; adb shell input keyevent KEYCODE_SLEEP; sleep 45; B=$(sql 'select coalesce(max(seq),0) from radio_segments'); echo "ekran kapalıyken yayın: $A -> $B"; [ $((B-A)) -ge 8 ] || { F=1; echo "KALDI: ekran kapalıyken yayın"; }
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; adb shell monkey -p com.nursohbet.studyo -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 4; ak bitir; kill $KON 2>/dev/null
i=0; for e in "1080x1920 480" "1080x2400 440" "1440x3200 600" "1600x2560 320"; do i=$((i+1)); set -- $e; adb shell wm size $1; adb shell wm density $2; sleep 3; ak konsolac; shot "ekran-$i-dik"; adb shell settings put system accelerometer_rotation 0; adb shell settings put system user_rotation 1; sleep 3; shot "ekran-$i-yatay"; adb shell settings put system user_rotation 0; sleep 2; done; adb shell wm size reset; adb shell wm density reset
echo; node --experimental-strip-types scripts/e2e.ts olc-karar || F=1
adb logcat -d | grep -E 'AndroidRuntime|ReactNativeJS|FATAL|ANR in|nur-|MediaCodec.*rror|AudioRecord' | tail -120 > kanit/logcat.txt; cp /tmp/olc.json kanit/ 2>/dev/null; cp ./*.png kanit/ 2>/dev/null; find "$HOME/.maestro/tests" -name '*.png' -exec cp {} kanit/ \; 2>/dev/null
echo "SONUC: $F"; exit $F; fi
if [ -n "$YON" ]; then
ak yonetici; shot 1-yonetici-yayin; sleep 12
A=$(sql 'select coalesce(max(seq),0) from radio_segments'); adb shell input keyevent KEYCODE_HOME; sleep 40; B=$(sql 'select coalesce(max(seq),0) from radio_segments'); echo "arka planda mikrofon: $A -> $B"; [ $((B-A)) -ge 7 ] || { F=1; echo "KALDI: arka plan mikrofon"; }
node --experimental-strip-types scripts/e2e.ts ses || F=1
adb shell monkey -p com.nursohbet.studyo -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 3
ak bitir; echo "yayin durumu: $(sql "select string_agg(status,',') from radio_streams")"
if [ -n "$KUL" ]; then # hızlı yönetici sınamasında atlanır
ak dosya; shot 2-dosya; echo "yuklenen: $(sql "select string_agg(title||' '||duration_ms,',') from radio_tracks where path not like 'https%'")"; echo "sira: $(sql "select mode||' '||jsonb_array_length(queue) from radio_streams where status='live'")"
for i in 1 2 3; do adb shell dumpsys activity activities | grep -m1 -i topResumed | grep -qi documentsui && adb shell input keyevent KEYCODE_BACK && sleep 1; done
ak kuranliste; shot 3-kuranliste; echo "sira: $(sql "select mode||' '||jsonb_array_length(queue)||' '||(queue->0->>'title') from radio_streams where status='live'")"
fi
adb shell am force-stop com.nursohbet.studyo
fi
echo; node --experimental-strip-types scripts/e2e.ts muzik || F=1
if [ -n "$KUL" ]; then
ak kullanici; shot 4-kullanici-radyo
adb shell input keyevent KEYCODE_HOME; adb shell input keyevent KEYCODE_SLEEP; sleep 100
B=$(sql "select count(*) from radio_listeners where last_seen > now()-interval '45 seconds'"); echo "ekran kapali 100 sn sonra dinleyici: $B"; [ "$B" -ge 1 ] || { echo "KALDI: arka plan radyo"; F=1; }
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; adb shell monkey -p com.nursohbet.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 4
ak kuran; shot 5-kuran-dinle; adb shell input keyevent KEYCODE_HOME; sleep 45; M=$(adb shell dumpsys media_session | grep -E 'state=PLAYING|description=' | tr '\n' ' '); echo "kuran arka plan: $M" | cut -c1-600; echo "$M" | grep -q 'Suresi' || { echo "KALDI: arka plan Kur'an"; F=1; }
adb shell monkey -p com.nursohbet.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 3
ak takip; shot 6-takip
# Namaz Vakti reklamı: dokununca iniyor, kuruluyor, sonra "Aç" diyor mu?
adb shell settings put global package_verifier_enable 0; adb shell settings put global verifier_verify_adb_installs 0; adb shell appops set com.nursohbet.app REQUEST_INSTALL_PACKAGES allow
ak reklam; sleep 8; shot reklam-acildi; N=$(adb shell pm list packages | grep -c com.nurvakti.global); U=$(adb shell dumpsys activity activities | grep -m1 -i topResumed | grep -c com.nurvakti.global); echo "reklamdaki uygulama: kurulu=$N açık=$U"; [ "$N$U" = 11 ] || { echo "KALDI: reklam"; F=1; }
adb shell monkey -p com.nursohbet.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 3
ak gez
ak uyekanal; shot 6-uye-yayinda; sleep 22; S=$(sql "select slug from radio_channels where owner_id is not null"); echo "uye kanali: $S"; node --experimental-strip-types scripts/e2e.ts ses "$S" || F=1
ak kanalmesaj; shot 7-kanal-mesaj
echo "yayinda: $(sql "select c.name||' '||s.mode from radio_streams s join radio_channels c on c.id=s.channel_id where s.status<>'ended'" | tr '\n' ';')"
ak anasayfa; shot 8-anasayfa
else node --experimental-strip-types scripts/e2e.ts alikanal || F=1; sleep 95
fi
if [ -n "$YON" ]; then
ak yonetim; shot 9-yonetim; U=$(sql "select count(*) from auth.users where email='ali@test.dev'"); K=$(sql "select count(*) from radio_channels where owner_id is not null"); echo "silinen uye: $U, kanali: $K"; [ "$U$K" = 00 ] || { echo "KALDI: hesap silme"; F=1; }
adb shell input keyevent KEYCODE_HOME; sleep 3; node --experimental-strip-types scripts/e2e.ts yeniuye || F=1; sleep 9; H=$(adb shell dumpsys notification --noredact | tr -d '\r' | grep -c 'Yeni üye: Zeynep'); echo "yöneticinin telefonuna düşen haber: $H"; [ "$H" -ge 1 ] || { echo "KALDI: yönetici haberi"; F=1; }
adb shell cmd statusbar expand-notifications; sleep 2; shot 9b-yonetici-haber; ak haber
ak kendikanal; shot 10-kendi-kanal; sleep 22; S=$(sql "select slug from radio_channels where name='Yonetici Kanalim'"); node --experimental-strip-types scripts/e2e.ts ses "$S" || F=1
[ -z "$KUL" ] || { ak anasayfa2; shot 11-anasayfa-yonetici; }
fi
cp ./*.png kanit/ 2>/dev/null; find "$HOME/.maestro/tests" -name '*.png' -exec cp {} kanit/ \; 2>/dev/null
adb logcat -d | grep -E 'AndroidRuntime|ReactNativeJS|FATAL|ExoPlayer|ANR in' | tail -80 > kanit/logcat.txt
echo "SONUC: $F"; exit $F
