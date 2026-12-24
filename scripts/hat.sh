#!/usr/bin/env bash
# Canlı hattı (sunucu/canli) sınama için bu makinede açar ya da kapatır: hat.sh ac | kapa
D="$(cd "$(dirname "$0")/.." && pwd)/sunucu/canli"
kapa() { pkill -f 'wrangler.* dev' 2>/dev/null; pkill -f workerd 2>/dev/null; sleep 1; }
case "$1" in
  ac) kapa; cd "$D"; [ -d node_modules ] || npm i --no-audit --no-fund >/dev/null 2>&1
      CI=1 WRANGLER_SEND_METRICS=false nohup npx wrangler dev --ip 0.0.0.0 --port 8787 --var "SUPABASE_URL:${API_URL:-http://127.0.0.1:54321}" --var "SUPABASE_KEY:$ANON_KEY" >> /tmp/hat.log 2>&1 &
      for _ in $(seq 90); do curl -s -m 2 http://127.0.0.1:8787/ | grep -q 'canlı hat' && { echo "canlı hat açık"; exit 0; }; sleep 1; done; tail -20 /tmp/hat.log; exit 1 ;;
  kapa) kapa; echo "canlı hat kapalı" ;;
esac
