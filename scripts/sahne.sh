#!/usr/bin/env bash
# TikTok ve benzeri programlar için tam ekran yayın sayfasını (sahne/) site klasörüne kurar: sahne.sh <site klasörü>
set -e; cd "$(dirname "$0")/.."; H="$1/sahne"; mkdir -p "$H/res" "$H/gorsel" "$H/yazi"; cp sahne/index.html "$H/"; cp assets/konsol/{alt-cami,fener-sol,baslik}.webp "$H/res/"; cp assets/gorsel/*.webp "$H/gorsel/"
F=node_modules/@expo-google-fonts/figtree; cp $F/500Medium/Figtree_500Medium.ttf "$H/yazi/figtree-500.ttf"; cp $F/700Bold/Figtree_700Bold.ttf "$H/yazi/figtree-700.ttf"; cp node_modules/hls.js/dist/hls.light.min.js "$H/"; du -sh "$H"
