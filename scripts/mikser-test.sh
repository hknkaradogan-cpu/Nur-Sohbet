#!/usr/bin/env bash
# Mikser çekirdeğini bilgisayarda sınar: aynı Kotlin kodu, gerçek konuşma kaydı. Gerekenler: java, kotlinc, ffmpeg.
set -euo pipefail; cd "$(dirname "$0")/.."; T=$(mktemp -d); K=modules/nur-mikser/android/src/main/java/expo/modules/nurmikser
ffmpeg -y -loglevel error -i tests/ses/konusma.wav -ar 44100 -ac 1 -c:a pcm_s16le "$T/konusma.wav"
"${KOTLINC:-kotlinc}" -nowarn -include-runtime -d "$T/mikser.jar" tests/mikser/Sinama.kt $K/Dsp.kt $K/Karistirici.kt
java -Dstdout.encoding=UTF-8 -Dfile.encoding=UTF-8 -cp "$T/mikser.jar" SinamaKt "$T/konusma.wav"
