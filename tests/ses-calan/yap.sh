#!/usr/bin/env bash
# İki küçük sınama uygulaması derler: sesini paylaşan (test.ses) ve paylaşmaya izin vermeyen (test.yasak).
set -euo pipefail; D=$(cd "$(dirname "$0")" && pwd); C=${1:-$PWD}; T=$(mktemp -d); cd "$T"
B=${BT:-$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)}; J=${AJ:-$(ls -d "$ANDROID_HOME"/platforms/android-3[4-9]*/android.jar | sort -V | tail -1)}
keytool -genkeypair -keystore k.jks -storepass sinama -keypass sinama -alias s -keyalg RSA -validity 999 -dname CN=sinama >/dev/null 2>&1
mkdir s && javac -nowarn -source 11 -target 11 -classpath "$J" -d s "$D/Ses.java" 2>/dev/null && "$B/d8" --release --min-api 29 --lib "$J" --output . $(find s -name '*.class')
for x in "test.ses true" "test.yasak false"; do set -- $x; cat > AndroidManifest.xml <<M
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="$1"><uses-sdk android:minSdkVersion="29" android:targetSdkVersion="34"/><uses-permission android:name="android.permission.FOREGROUND_SERVICE"/><uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK"/><uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
<application android:label="$1" android:allowAudioPlaybackCapture="$2"><activity android:name="test.ses.Ses" android:exported="true"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity><service android:name="test.ses.Ses\$Calar" android:foregroundServiceType="mediaPlayback"/></application></manifest>
M
"$B/aapt2" link -o ham.apk --manifest AndroidManifest.xml -I "$J"; zip -qj ham.apk classes.dex; "$B/zipalign" -f 4 ham.apk hiz.apk; "$B/apksigner" sign --ks k.jks --ks-pass pass:sinama --out "$C/$1.apk" hiz.apk; ls -la "$C/$1.apk"; done
