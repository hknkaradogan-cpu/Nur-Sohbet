#!/usr/bin/env bash
# Şemayı geçici bir yerel Postgres'e kurar ve yetki sınamalarını çalıştırır.
set -euo pipefail
cd "$(dirname "$0")/.."; B=$(ls -d /usr/lib/postgresql/*/bin | tail -1); D=$(mktemp -d); chmod 777 "$D"
R() { if [ "$(id -u)" = 0 ]; then su postgres -c "$1"; else bash -c "$1"; fi; }
R "$B/initdb -D $D/d -U postgres >/dev/null && $B/pg_ctl -D $D/d -o '-p 54399 -k $D' -w -l $D/log start >/dev/null"
trap 'R "$B/pg_ctl -D $D/d -m immediate stop >/dev/null"' EXIT
P="psql -h $D -p 54399 -U postgres -q -v ON_ERROR_STOP=1"
$P -f tests/yerel_stub.sql
for f in supabase/migrations/*.sql; do sed 's/^create extension.*pg_cron.*//' "$f" | $P -1 -f - ; done
$P -t -f tests/yetki.sql 2>&1 | grep -vE '^\s*$'
