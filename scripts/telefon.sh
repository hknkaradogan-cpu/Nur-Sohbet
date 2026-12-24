#!/usr/bin/env bash
# Android emülatöründe iki uygulamayı da gerçekten çalıştırır.
set -uo pipefail; export PATH="$PATH:$HOME/.maestro/bin"; mkdir -p kanit; F=0
sql() { psql "$DB_URL" -Atc "$1"; }
shot() { adb exec-out screencap -p > "kanit/$1.png"; }
ak() { echo; echo "== $1"; maestro test -e PW="$TEST_PW" "tests/telefon/$1.yaml" || { F=1; echo "KALDI: $1"; shot "HATA-$1"; }; }
adb shell settings put global hide_error_dialogs 1; adb shell settings put secure anr_show_background 0; sleep 45
adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r user.apk && adb install -r admin.apk || exit 1
for p in com.nursohbet.app com.nursohbet.studyo; do adb shell pm grant $p android.permission.POST_NOTIFICATIONS; adb shell pm grant $p android.permission.RECORD_AUDIO; done
ffmpeg -y -loglevel error -f lavfi -i sine=frequency=500:duration=40 -b:a 64k Telefon_Ilahisi.mp3; adb push Telefon_Ilahisi.mp3 /sdcard/Download/ >/dev/null; adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1; sleep 3
adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton; sleep 8; echo "tuş çubuğu: $(adb shell dumpsys window | tr -d "\r" | grep -m1 -oE "type=navigationBars frame=[^ ]*") kip $(adb shell settings get secure navigation_mode)" # üç tuşlu gezinme: alt boşluklar da sınansın
adb logcat -c
sql "insert into radio_tracks(title,artist,category,path,duration_ms,rights_confirmed,shared) select n||'. '||t,'Mişari Raşid el-Afâsî','kuran','https://cdn.mp3quran.net/audio/mishary-alafasy/r1/'||lpad(n::text,3,'0')||'.mp3',ms,true,true from (values (1,'Fâtiha',45000),(112,'İhlâs',21000)) v(n,t,ms) on conflict do nothing" >/dev/null
ak yonetici; shot 1-yonetici-yayin; sleep 12
A=$(sql 'select coalesce(max(seq),0) from radio_segments'); adb shell input keyevent KEYCODE_HOME; sleep 40; B=$(sql 'select coalesce(max(seq),0) from radio_segments'); echo "arka planda mikrofon: $A -> $B"; [ $((B-A)) -ge 7 ] || { F=1; echo "KALDI: arka plan mikrofon"; }
node --experimental-strip-types scripts/e2e.ts ses || F=1
adb shell monkey -p com.nursohbet.studyo -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 3
ak bitir; echo "yayin durumu: $(sql "select string_agg(status,',') from radio_streams")"
ak dosya; shot 2-dosya; echo "yuklenen: $(sql "select string_agg(title||' '||duration_ms,',') from radio_tracks where path not like 'https%'")"; echo "sira: $(sql "select mode||' '||jsonb_array_length(queue) from radio_streams where status='live'")"
for i in 1 2 3; do adb shell dumpsys activity activities | grep -m1 -i topResumed | grep -qi documentsui && adb shell input keyevent KEYCODE_BACK && sleep 1; done
ak kuranliste; shot 3-kuranliste; echo "sira: $(sql "select mode||' '||jsonb_array_length(queue)||' '||(queue->0->>'title') from radio_streams where status='live'")"
adb shell am force-stop com.nursohbet.studyo
echo; node --experimental-strip-types scripts/e2e.ts muzik || F=1
ak kullanici; shot 4-kullanici-radyo
adb shell input keyevent KEYCODE_HOME; adb shell input keyevent KEYCODE_SLEEP; sleep 100
B=$(sql "select count(*) from radio_listeners where last_seen > now()-interval '45 seconds'"); echo "ekran kapali 100 sn sonra dinleyici: $B"; [ "$B" -ge 1 ] || { echo "KALDI: arka plan radyo"; F=1; }
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; adb shell monkey -p com.nursohbet.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 4
ak kuran; shot 5-kuran-dinle; adb shell input keyevent KEYCODE_HOME; sleep 45; M=$(adb shell dumpsys media_session | grep -E 'state=PLAYING|description=' | tr '\n' ' '); echo "kuran arka plan: $M" | cut -c1-600; echo "$M" | grep -q 'Suresi' || { echo "KALDI: arka plan Kur'an"; F=1; }
adb shell monkey -p com.nursohbet.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 3
ak takip; shot 6-takip
# Ezan: kilitli ekranda çalıyor mu, alarmlar doğru vakitlere kuruldu mu?
adb shell pm grant com.nursohbet.app android.permission.ACCESS_FINE_LOCATION; adb shell pm grant com.nursohbet.app android.permission.ACCESS_COARSE_LOCATION; adb shell media volume --stream 4 --set 5 >/dev/null 2>&1
ak ezan; adb shell input keyevent KEYCODE_SLEEP; adb shell dumpsys alarm | tr -d '\r' > alarm.txt; node --experimental-strip-types scripts/ezan-dogrula.ts "Üsküdar" < alarm.txt || { echo "KALDI: ezan alarmları"; F=1; }
sleep 62; S=$(adb shell dumpsys activity services com.nursohbet.app | grep -c 'ServiceRecord.*EzanServisi'); A=$(adb shell dumpsys audio | tr -d '\r' | grep -E 'USAGE_ALARM' | grep -c 'state:started'); echo "kilitli ekranda ezan: servis=$S ses=$A"; adb logcat -d -s NurEzan | tail -2; [ "$S" -ge 1 ] && [ "$A" -ge 1 ] || { echo "KALDI: ezan çalmadı"; F=1; }
adb shell input keyevent KEYCODE_WAKEUP; sleep 2; shot ezan-kilit; adb shell wm dismiss-keyguard; adb shell cmd statusbar expand-notifications; sleep 2; shot ezan-bildirim; ak ezandur; sleep 3; adb shell cmd statusbar collapse
S=$(adb shell dumpsys activity services com.nursohbet.app | grep -c 'ServiceRecord.*EzanServisi'); echo "durdurulunca servis: $S"; [ "$S" = 0 ] || { echo "KALDI: ezan durmadı"; F=1; }
sleep 4; echo "ezandan sonra tilavet: $(adb shell dumpsys media_session | grep -c 'state=PLAYING')"
adb shell cmd location set-location-enabled true; adb shell settings put secure location_mode 3; (for i in $(seq 1 60); do adb emu geo fix 32.8543 39.9208 >/dev/null 2>&1; sleep 2; done) & G=$!
ak konum; kill $G 2>/dev/null; sleep 3; adb shell input keyevent KEYCODE_HOME; sleep 4; shot ezan-widget; echo "widget: $(adb shell dumpsys appwidget | tr -d '\r' | grep -c 'BuyukWidget')"
adb shell monkey -p com.nursohbet.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 3
ak ibadet; ak gez
ak uyekanal; shot 6-uye-yayinda; sleep 22; S=$(sql "select slug from radio_channels where owner_id is not null"); echo "uye kanali: $S"; node --experimental-strip-types scripts/e2e.ts ses "$S" || F=1
ak kanalmesaj; shot 7-kanal-mesaj
echo "yayinda: $(sql "select c.name||' '||s.mode from radio_streams s join radio_channels c on c.id=s.channel_id where s.status<>'ended'" | tr '\n' ';')"
ak anasayfa; shot 8-anasayfa
ak yonetim; shot 9-yonetim; U=$(sql "select count(*) from auth.users where email='ali@test.dev'"); K=$(sql "select count(*) from radio_channels where owner_id is not null"); echo "silinen uye: $U, kanali: $K"; [ "$U$K" = 00 ] || { echo "KALDI: hesap silme"; F=1; }
adb shell input keyevent KEYCODE_HOME; sleep 3; node --experimental-strip-types scripts/e2e.ts yeniuye || F=1; sleep 9; H=$(adb shell dumpsys notification --noredact | tr -d '\r' | grep -c 'Yeni üye: Zeynep'); echo "yöneticinin telefonuna düşen haber: $H"; [ "$H" -ge 1 ] || { echo "KALDI: yönetici haberi"; F=1; }
adb shell cmd statusbar expand-notifications; sleep 2; shot 9b-yonetici-haber; ak haber
ak kendikanal; shot 10-kendi-kanal; sleep 22; S=$(sql "select slug from radio_channels where name='Yonetici Kanalim'"); node --experimental-strip-types scripts/e2e.ts ses "$S" || F=1
ak anasayfa2; shot 11-anasayfa-yonetici
cp ./*.png kanit/ 2>/dev/null; find "$HOME/.maestro/tests" -name '*.png' -exec cp {} kanit/ \; 2>/dev/null
adb logcat -d | grep -E 'AndroidRuntime|ReactNativeJS|FATAL|ExoPlayer|ANR in' | tail -80 > kanit/logcat.txt
# Telefon yeniden başlayınca ezan alarmları geri kuruluyor mu?
N1=$(adb shell dumpsys alarm | grep -c 'com.nursohbet.app}'); adb reboot; adb wait-for-device; for i in $(seq 1 90); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; sleep 2; done; sleep 45; N2=$(adb shell dumpsys alarm | grep -c 'com.nursohbet.app}'); echo "yeniden başlatma: $N1 -> $N2 alarm"; [ "$N2" -ge 5 ] || { echo "KALDI: açılışta alarmlar"; F=1; }
echo "SONUC: $F"; exit $F
