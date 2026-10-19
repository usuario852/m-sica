#!/usr/bin/env bash
# Reinicia datos de demostración, compila, levanta el servidor y corre el recorrido E2E.
set -e
cd "$(dirname "$0")/.."
kill $(pgrep -f "^next-server") 2>/dev/null || true
sleep 1
rm -rf .data/pglite
npx tsx scripts/seed.ts
npx tsx scripts/ids.ts
npx next build > /tmp/build.log 2>&1 || { tail -30 /tmp/build.log; exit 1; }
(nohup npx next start -p 3100 > /tmp/next.log 2>&1 &)
sleep 5
BASE=http://localhost:3100 node scripts/e2e.mjs
