#!/usr/bin/env bash
# Android emülatöründe iki uygulamayı da gerçekten çalıştırır.
set -uo pipefail; export PATH="$PATH:$HOME/.maestro/bin"; mkdir -p kanit; F=0
sql() { psql "$DB_URL" -Atc "$1"; }
shot() { adb exec-out screencap -p > "kanit/$1.png"; }
adb shell settings put global hide_error_dialogs 1; adb shell settings put secure anr_show_background 0; sleep 45
adb shell input keyevent KEYCODE_HOME; sleep 5; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1
adb install -r user.apk && adb install -r admin.apk || exit 1
for p in com.nursohbet.app com.nursohbet.studyo; do adb shell pm grant $p android.permission.POST_NOTIFICATIONS; done; adb shell pm grant com.nursohbet.studyo android.permission.RECORD_AUDIO
adb logcat -c
echo "== yonetici: giris ve mikrofon yayini"
maestro test -e PW="$TEST_PW" tests/telefon/yonetici.yaml || F=1; shot 1-yonetici-yayin; sleep 22; shot 2-yonetici-yayinda
echo "parca sayisi: $(sql 'select count(*) from radio_segments')"; node --experimental-strip-types scripts/e2e.ts ses || F=1
maestro test tests/telefon/bitir.yaml || F=1; sleep 2; echo "yayin durumu: $(sql "select string_agg(status,',') from radio_streams")"; shot 3-yonetici-bitti
echo "== kullanici: misafir, radyo, arka plan"
node --experimental-strip-types scripts/e2e.ts muzik || F=1
maestro test tests/telefon/kullanici.yaml || F=1; shot 4-kullanici-radyo
S=$(sql "select count(*) from radio_listeners where last_seen > now()-interval '40 seconds'"); echo "dinleyici: $S"; [ "$S" -ge 1 ] || F=1
adb shell input keyevent KEYCODE_HOME; adb shell input keyevent KEYCODE_SLEEP; sleep 100
B=$(sql "select count(*) from radio_listeners where last_seen > now()-interval '45 seconds'"); echo "ekran kapali 100 sn sonra dinleyici: $B"; [ "$B" -ge 1 ] || { echo "ARKA PLAN KALDI"; F=1; }
adb shell dumpsys media_session | grep -A12 'com.nursohbet.app' | grep -E 'state=|description' | head -4; adb shell dumpsys audio | grep -i 'com.nursohbet\|state:started' | head -5
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; adb shell monkey -p com.nursohbet.app -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 4; shot 5-kullanici-donus
maestro test tests/telefon/gez.yaml || F=1; cp ~/.maestro/tests/*/*.png kanit/ 2>/dev/null; cp *.png kanit/ 2>/dev/null
adb logcat -d | grep -E 'AndroidRuntime|ReactNativeJS|FATAL|ExoPlayer|MediaRecorder|ANR in' | tail -60 > kanit/logcat.txt
exit $F
