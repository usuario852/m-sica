#!/usr/bin/env bash
# Reset local E2E data, build app, launch server, and run Playwright smoke flow.
set -euo pipefail
cd "$(dirname "$0")/.."

# Safety guard: this script deletes the dedicated local E2E database and writes fixtures.
# Never let a developer's DATABASE_URL (which could point to production Supabase) be used.
if [[ "${MUSICA_ALLOW_E2E_RESET:-}" != "1" ]]; then
  echo "Refusing to reset E2E data. Re-run with MUSICA_ALLOW_E2E_RESET=1 after reviewing this script." >&2
  exit 2
fi
if [[ -n "${DATABASE_URL:-}" ]]; then
  echo "Refusing E2E run while DATABASE_URL is set. This flow is local-only and must never touch remote PostgreSQL/Supabase." >&2
  exit 2
fi

# Never kill arbitrary Next.js processes: that could terminate a developer's server.
# Fail if the dedicated E2E port is already occupied, then clean up only our own PID.
if (echo > /dev/tcp/127.0.0.1/3100) >/dev/null 2>&1; then
  echo "Port 3100 is already in use. Stop the service intentionally or choose another E2E port." >&2
  exit 2
fi

# `next start` es modo producción y la app (correctamente) exige PostgreSQL en producción.
# El E2E usa una base PostgreSQL LOCAL y DESECHABLE: E2E_PG_ADMIN_URL apunta a un servidor en 127.0.0.1/localhost
# (p. ej. postgres://ci@127.0.0.1:5432/postgres) y el script crea/borra su propia base e2e_<pid>.
: "${E2E_PG_ADMIN_URL:?Define E2E_PG_ADMIN_URL=postgres://usuario@127.0.0.1:5432/postgres (servidor local)}"
case "$E2E_PG_ADMIN_URL" in
  postgres://*@127.0.0.1:*|postgres://*@localhost:*|postgresql://*@127.0.0.1:*|postgresql://*@localhost:*) ;;
  *) echo "E2E_PG_ADMIN_URL debe apuntar a 127.0.0.1 o localhost." >&2; exit 2 ;;
esac
E2E_DB="e2e_$$"
psql "$E2E_PG_ADMIN_URL" -qc "CREATE DATABASE $E2E_DB" >/dev/null
E2E_URL="${E2E_PG_ADMIN_URL%/*}/$E2E_DB"

APP_PID=""
cleanup() {
  if [[ -n "$APP_PID" ]] && kill -0 "$APP_PID" 2>/dev/null; then
    kill "$APP_PID" 2>/dev/null || true
    wait "$APP_PID" 2>/dev/null || true
  fi
  psql "$E2E_PG_ADMIN_URL" -qc "DROP DATABASE IF EXISTS $E2E_DB WITH (FORCE)" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

DATABASE_URL="$E2E_URL" npx tsx scripts/seed.ts
DATABASE_URL="$E2E_URL" npx tsx scripts/ids.ts
npx next build > /tmp/musica-build-e2e.log 2>&1 || { tail -30 /tmp/musica-build-e2e.log; exit 1; }
DATABASE_URL="$E2E_URL" CRON_SECRET=e2e-local ./node_modules/.bin/next start -p 3100 > /tmp/musica-next-e2e.log 2>&1 &
APP_PID=$!

ready=0
for _ in $(seq 1 30); do
  if curl --silent --fail http://127.0.0.1:3100/login >/dev/null; then
    ready=1
    break
  fi
  if ! kill -0 "$APP_PID" 2>/dev/null; then
    echo "Next.js exited before becoming ready; log follows:" >&2
    tail -60 /tmp/musica-next-e2e.log >&2 || true
    exit 1
  fi
  sleep 1
done
if [[ "$ready" != "1" ]]; then
  echo "Next.js did not become ready within 30 seconds; log follows:" >&2
  tail -60 /tmp/musica-next-e2e.log >&2 || true
  exit 1
fi
BASE=http://127.0.0.1:3100 node scripts/e2e.mjs
# Perfiles móviles emulados (iPhone 13 sobre WebKit si está instalado; Pixel 7 sobre Chromium).
BASE=http://127.0.0.1:3100 node scripts/e2e-mobile.mjs
