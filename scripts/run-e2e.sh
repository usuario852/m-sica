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

# Always use a dedicated data directory; never delete the normal dev database (.data/pglite).
export PGLITE_DIR="$PWD/.data/e2e-pglite"
case "$PGLITE_DIR" in
  "$PWD"/.data/e2e-pglite) ;;
  *) echo "Unsafe PGLITE_DIR path." >&2; exit 2 ;;
esac

# Never kill arbitrary Next.js processes: that could terminate a developer's server.
# Fail if the dedicated E2E port is already occupied, then clean up only our own PID.
if (echo > /dev/tcp/127.0.0.1/3100) >/dev/null 2>&1; then
  echo "Port 3100 is already in use. Stop the service intentionally or choose another E2E port." >&2
  exit 2
fi

APP_PID=""
cleanup() {
  if [[ -n "$APP_PID" ]] && kill -0 "$APP_PID" 2>/dev/null; then
    kill "$APP_PID" 2>/dev/null || true
    wait "$APP_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

rm -rf -- "$PGLITE_DIR"
npx tsx scripts/seed.ts
npx tsx scripts/ids.ts
npx next build > /tmp/musica-build-e2e.log 2>&1 || { tail -30 /tmp/musica-build-e2e.log; exit 1; }
./node_modules/.bin/next start -p 3100 > /tmp/musica-next-e2e.log 2>&1 &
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
