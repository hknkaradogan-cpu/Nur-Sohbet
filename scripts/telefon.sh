#!/usr/bin/env bash
# Android emülatöründe iki uygulamayı da gerçekten çalıştırır.
set -uo pipefail; export PATH="$PATH:$HOME/.maestro/bin"; mkdir -p kanit; F=0
sql() { psql "$DB_URL" -Atc "$1"; }
shot() { adb exec-out screencap -p > "kanit/$1.png"; }
ak() { echo; echo "== $1"; maestro test -e PW="$TEST_PW" -e APP="${APP:-}" -e MOD="${MOD:-}" -e N="${N:-}" "tests/telefon/$1.yaml" || { F=1; echo "KALDI: $1"; shot "HATA-$1"; }; }
adb shell settings put global hide_error_dialogs 1; adb shell settings put secure anr_show_background 0; sleep 45
adb shell input keyevent KEYCODE_HOME; sleep 5
KUL=1; YON=1; case "${TARAF:-}" in user|konsolu*) YON=;; admin|konsol*) KUL=;; esac # TARAF=user, admin: o uygulama; konsol, konsolu: ses mikseri yönetici ve kullanıcı uygulamasında, konsol2 ve konsolu2: ikinci yarısı
[ -z "$KUL" ] || adb install -r user.apk || exit 1; [ -z "$YON" ] || adb install -r admin.apk || exit 1
for p in com.nursohbet.app com.nursohbet.studyo; do adb shell pm grant $p android.permission.POST_NOTIFICATIONS; adb shell pm grant $p android.permission.RECORD_AUDIO; adb shell dumpsys deviceidle whitelist +$p >/dev/null; done
ffmpeg -y -loglevel error -f lavfi -i sine=frequency=500:duration=3000 -af volume=8dB -b:a 32k Telefon_Ilahisi.mp3; adb push Telefon_Ilahisi.mp3 /sdcard/Download/ >/dev/null; adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1; sleep 3
adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton; sleep 8; echo "tuş çubuğu: $(adb shell dumpsys window | tr -d "\r" | grep -m1 -oE "type=navigationBars frame=[^ ]*") kip $(adb shell settings get secure navigation_mode)" # üç tuşlu gezinme: alt boşluklar da sınansın
adb logcat -c
sql "insert into radio_tracks(title,artist,category,path,duration_ms,rights_confirmed,shared) select n||'. '||t,'Mişari Raşid el-Afâsî','kuran','https://cdn.mp3quran.net/audio/mishary-alafasy/r1/'||lpad(n::text,3,'0')||'.mp3',ms,true,true from (values (1,'Fâtiha',45000),(112,'İhlâs',21000)) v(n,t,ms) on conflict do nothing" >/dev/null
if [[ "${TARAF:-}" == konsol* ]]; then # ses mikseri: iki uygulamada da aynı denemeler, dinleyicinin duyduğu ses ölçülür. Bu derlemede mikrofon 7 sn konuşma, 7 sn sessizlik duyar.
adb install -r test.ses.apk && adb install -r test.yasak.apk || exit 1
if [[ "$TARAF" != konsolu* ]]; then APP=com.nursohbet.studyo; ak yonetici; SLUG=nur-fm; else APP=com.nursohbet.app; ak k-uye; SLUG=$(sql "select slug from radio_channels where owner_id is not null"); fi; echo "kanal: $SLUG"
olc() { node --experimental-strip-types scripts/e2e.ts olc "$1" "$SLUG" "${2:-500}" || F=1; }; one() { adb shell monkey -p $APP -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 3; }; ses() { adb shell am start -n "$1/test.ses.Ses" >/dev/null; }
HATAYAR() { sql "update app_settings set value='{\"dilim\":1000,\"hat\":$1,\"liste\":\"/rest/v1/rpc/radyo.m3u8?kanal={kanal}&sistem={sistem}&apikey={anahtar}\"}' where key='canli'" >/dev/null; }; HATAYAR '"ws://10.0.2.2:8787"'; hatolc() { node --experimental-strip-types scripts/e2e.ts hatolc "$SLUG" "${1:-500}" || F=1; }
if [[ "$TARAF" != *2 ]]; then export OLC_ATLA=uygulama,uygulama-kisik,uygulama-konus,kalici,ortam,acil,baglanti-geldi
ak k-devral; sleep 6; olc devral
ak k-muzik; sleep 4; hatolc; olc muzik; olc mik-kapali
ak k-konus; sleep 9; olc akilli; ak k-sus; sleep 5; olc konusma-bitti
MOD=Elle; ak k-mod; ak k-konus; sleep 5; olc elle; ak k-sus; MOD=Akıllı; ak k-mod
ses test.ses; sleep 9; shot baska-uygulama; olc odak; adb shell am force-stop test.ses; one; ak k-odak
ak bitir
else export OLC_ATLA=devral,mik-kapali,akilli,konusma-bitti,elle,odak
ak k-muzik; ak k-basla; sleep 4; hatolc; olc muzik
ak k-ortam; sleep 4; olc ortam; ak k-acil; sleep 4; olc acil
ak k-gorsel; adb shell content query --uri content://media/external/audio/media --projection _display_name:duration:relative_path:_size | grep -a "Nur Dini" || { echo "KALDI: kayıt dosyası"; F=1; }
ak k-sessiz; ak k-konus; adb shell svc wifi disable; adb shell svc data disable; ak k-koptu; adb shell svc wifi enable; adb shell svc data enable; ak k-geldi; sleep 9; hatolc; olc baglanti-geldi
A=$(sql 'select coalesce(max(seq),0) from radio_segments'); adb shell input keyevent KEYCODE_HOME; adb shell input keyevent KEYCODE_SLEEP; sleep 45; B=$(sql 'select coalesce(max(seq),0) from radio_segments'); echo "ekran kapalıyken yayın: $A -> $B"; [ $((B-A)) -ge 38 ] || { F=1; echo "KALDI: ekran kapalıyken yayın"; }; hatolc
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; sleep 2
# Bazı telefonlar uygulamayı arkadayken dondurur: çözülünce yayın sürüyor, nedeni kaydediliyor mu? Mikser sessizken de telefona ses veriyor mu?
adb shell dumpsys media.audio_flinger | tr -d '\r' | grep -iA6 'power history' | head -24
P() { sql 'select coalesce(max(seq),0) from radio_segments'; }; PID=$(adb shell pidof $APP | tr -d '\r'); adb shell "su 0 kill -STOP $PID"; sleep 5; A=$(P); sleep 9; B=$(P); adb shell "su 0 kill -CONT $PID"; sleep 20; C=$(P); [ "$PID" = "$(adb shell pidof $APP | tr -d '\r')" ] || { echo "uygulama kapandı: "; adb shell dumpsys activity exit-info $APP | grep -m3 -E 'reason|description'; }; T=$(sql "select string_agg(olay||' '||ms||' ms '||telefon||' pil:'||pil,', ') from private.yayin_tani"); echo "dondurulunca yayın: $A -> $B, çözülünce $C, kayıt: $T"
if [ $((B-A)) -le 1 ]; then [ $((C-B)) -ge 5 ] && [[ "$T" == dondu* ]] || { F=1; echo "KALDI: donma sonrası yayın"; }; else echo "bu emülatör dondurmayı uygulamadı"; fi; one
ak k-duzey; ak bitir; adb shell am force-stop $APP; sleep 2; ak k-ac; ak k-kaldi; ak k-muzik; ak k-basla; sleep 4; olc kalici; ak k-profil
ak k-uygulama; adb logcat -c; ses test.ses; sleep 9; olc uygulama 900; adb shell cmd media_session volume --stream 3 --set 1 >/dev/null; sleep 5; olc uygulama-kisik 900; adb shell cmd media_session volume --stream 3 --set 10 >/dev/null
one; ak k-konus; sleep 9; olc uygulama-konus 900; ak k-sus; adb logcat -d -s nur-sinama | tail -3; adb logcat -d -s nur-sinama | grep -q DURDU && { F=1; echo "KALDI: çalan uygulama duraklatıldı"; }
adb shell am force-stop test.ses; ses test.yasak; sleep 14; one; ak k-izinsiz; adb shell am force-stop test.yasak; ak bitir
i=0; for e in "1080x1920 480" "1080x2400 440" "1440x3200 600" "1600x2560 320"; do i=$((i+1)); set -- $e; adb shell wm size $1; adb shell wm density $2; sleep 3; ak k-ac; N=$i; ak k-ekran; done; adb shell wm size reset; adb shell wm density reset
fi
echo; node --experimental-strip-types scripts/e2e.ts olc-karar || F=1
adb logcat -d | grep -E 'AndroidRuntime|ReactNativeJS|FATAL|ANR in|nur-|MediaCodec.*rror|AudioRecord|MediaProjection' | tail -160 > kanit/logcat.txt; cp /tmp/olc.json kanit/ 2>/dev/null; cp ./*.png kanit/ 2>/dev/null; find "$HOME/.maestro/tests" -name '*.png' -exec cp {} kanit/ \; 2>/dev/null
echo "SONUC: $F"; exit $F; fi
if [ -n "$YON" ]; then
APP=com.nursohbet.studyo; ak yonetici; ak k-muzik; adb shell dumpsys deviceidle whitelist -$APP >/dev/null; ak k-pil; shot 1-yonetici-yayin; sleep 12
A=$(sql 'select coalesce(max(seq),0) from radio_segments'); adb shell input keyevent KEYCODE_HOME; sleep 40; B=$(sql 'select coalesce(max(seq),0) from radio_segments'); echo "arka planda mikrofon: $A -> $B"; [ $((B-A)) -ge 7 ] || { F=1; echo "KALDI: arka plan mikrofon"; }
node --experimental-strip-types scripts/e2e.ts ses || F=1
adb shell monkey -p com.nursohbet.studyo -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 3
ak bitir; echo "yayin durumu: $(sql "select string_agg(status,',') from radio_streams")"
ak dosya; shot 2-dosya; echo "yuklenen: $(sql "select string_agg(title||' '||duration_ms,',') from radio_tracks where path not like 'https%'")"; echo "sira: $(sql "select mode||' '||jsonb_array_length(queue) from radio_streams where status='live'")"
for i in 1 2 3; do adb shell dumpsys activity activities | grep -m1 -i topResumed | grep -qi documentsui && adb shell input keyevent KEYCODE_BACK && sleep 1; done
ak kuranliste; shot 3-kuranliste; echo "sira: $(sql "select mode||' '||jsonb_array_length(queue)||' '||(queue->0->>'title') from radio_streams where status='live'")"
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
# Yayıncı sessizken dinleyici ne görüyor? Yayın bitince ve dinleyici durdurunca oynatıcı ses listesini sormayı bırakıyor mu?
S() { sql "select coalesce(sum(calls),0) from extensions.pg_stat_statements where query ilike '%radio_playlist%' or query ilike '%radyo.m3u8%'"; }
adb shell am force-stop com.nursohbet.app; node --experimental-strip-types scripts/e2e.ts canli 110 & Y=$!; sleep 9; ak dinle; Z=$(S); echo "dinlerken istek sayısı: $Z"; [ "$Z" -ge 3 ] || { F=1; echo "KALDI: istek sayacı"; }
wait $Y || F=1; ak dinle-bitti; sleep 12; A=$(S); sleep 45; B=$(S); echo "yayın bittikten sonra 45 sn'de istek: $((B-A))"; [ $((B-A)) -le 1 ] || { F=1; echo "KALDI: yayın bitince istek sürüyor"; }
node --experimental-strip-types scripts/e2e.ts canli 120 & Y=$!; ak dinle-dur; sleep 6; A=$(S); sleep 30; B=$(S); echo "durdurduktan sonra 30 sn'de istek: $((B-A))"; [ $((B-A)) -le 1 ] || { F=1; echo "KALDI: durdurunca istek sürüyor"; }; wait $Y || F=1
# Canlı hat: telefondaki dinleyici sesi kaç milisaniye sonra duyuyor? Ekran kapalıyken de ölçülür. Hat kapanınca eski yola, açılınca yeniden hatta geçiyor mu?
sql "update app_settings set value='{\"dilim\":1000,\"hat\":\"ws://10.0.2.2:8787\",\"liste\":\"/rest/v1/rpc/radyo.m3u8?kanal={kanal}&sistem={sistem}&apikey={anahtar}\"}' where key='canli'" >/dev/null; adb shell setprop log.tag.nur-hat DEBUG; adb shell cmd media_session volume --stream 3 --set 12 >/dev/null; adb shell am force-stop com.nursohbet.app; adb logcat -c
fark() { local a b c; a=$(date +%s%3N); b=$(adb shell 'echo $EPOCHREALTIME' | tr -cd 0-9 | cut -c1-13); c=$(date +%s%3N); echo $((b-(a+c)/2)); }
gecikme() { adb shell dumpsys media.audio_flinger | tr -d '\r' > /tmp/guc.txt; node --experimental-strip-types scripts/e2e.ts gecikme "$1" "$(fark)" "$2" "$3" || { F=1; grep -A3 'power history' /tmp/guc.txt | head -12; adb logcat -d -s nur-hat | tail -4; }; }
node --experimental-strip-types scripts/e2e.ts hatcanli 600 8 & Y=$!; sleep 11; ak dinle-hat; sleep 42; gecikme 'canlı hat' 40 1500; adb shell input keyevent KEYCODE_HOME; adb shell input keyevent KEYCODE_SLEEP; sleep 45; gecikme 'canlı hat, ekran kapalı' 40 1500; adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard
A=$(S); bash scripts/hat.sh kapa; sleep 50; gecikme 'eski yol' 32 6500; B=$(S); echo "hat kapanınca eski yoldan istek: $((B-A))"; [ $((B-A)) -ge 16 ] || { F=1; echo "KALDI: hat kapanınca eski yola geçiş"; }; adb shell dumpsys media_session | grep -c 'state=PLAYING' | sed 's/^/çalan oturum: /'
bash scripts/hat.sh ac; sleep 80; gecikme 'hat yeniden açılınca' 32 1500; adb shell monkey -p com.nursohbet.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 3; shot radyo-hat; kill $Y 2>/dev/null; wait $Y 2>/dev/null
else node --experimental-strip-types scripts/e2e.ts alikanal || F=1; sleep 95
fi
if [ -n "$YON" ]; then
[ -z "$KUL" ] || node --experimental-strip-types scripts/e2e.ts muzik || F=1 # dinleyici denemeleri ana kanalın yayınını bitirdi
ak yonetim; shot 9-yonetim; U=$(sql "select count(*) from auth.users where email='ali@test.dev'"); K=$(sql "select count(*) from radio_channels where owner_id is not null"); echo "silinen uye: $U, kanali: $K"; [ "$U$K" = 00 ] || { echo "KALDI: hesap silme"; F=1; }
adb shell input keyevent KEYCODE_HOME; sleep 3; node --experimental-strip-types scripts/e2e.ts yeniuye || F=1; sleep 9; H=$(adb shell dumpsys notification --noredact | tr -d '\r' | grep -c 'Yeni üye: Zeynep'); echo "yöneticinin telefonuna düşen haber: $H"; [ "$H" -ge 1 ] || { echo "KALDI: yönetici haberi"; F=1; }
adb shell cmd statusbar expand-notifications; sleep 2; shot 9b-yonetici-haber; ak haber
ak kendikanal; shot 10-kendi-kanal; sleep 22; S=$(sql "select slug from radio_channels where name='Yonetici Kanalim'"); node --experimental-strip-types scripts/e2e.ts ses "$S" || F=1
[ -z "$KUL" ] || { ak anasayfa2; shot 11-anasayfa-yonetici; }
fi
cp ./*.png kanit/ 2>/dev/null; find "$HOME/.maestro/tests" -name '*.png' -exec cp {} kanit/ \; 2>/dev/null
adb logcat -d | grep -E 'AndroidRuntime|ReactNativeJS|FATAL|ExoPlayer|ANR in' | tail -80 > kanit/logcat.txt
echo "SONUC: $F"; exit $F
