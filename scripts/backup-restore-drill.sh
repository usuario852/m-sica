#!/usr/bin/env bash
# Simulacro de respaldo y RESTAURACIÓN (no basta exportar). Usa un servidor PostgreSQL LOCAL y datos ficticios.
#   E2E_PG_ADMIN_URL=postgres://usuario@127.0.0.1:5432/postgres bash scripts/backup-restore-drill.sh
# Para un respaldo REAL de Supabase usa la misma secuencia pg_dump/pg_restore con la cadena de conexión directa
# (no el pooler) y un pg_dump de versión >= a la del servidor; restaura SIEMPRE primero en una base nueva.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${E2E_PG_ADMIN_URL:?Define E2E_PG_ADMIN_URL hacia un servidor local}"
case "$E2E_PG_ADMIN_URL" in *@127.0.0.1:*|*@localhost:*) ;; *) echo "Solo servidor local." >&2; exit 2 ;; esac
[[ -z "${DATABASE_URL:-}" ]] || { echo "No ejecutar con DATABASE_URL definida." >&2; exit 2; }
SRC="drill_src_$$"; DST="drill_dst_$$"; BASE="${E2E_PG_ADMIN_URL%/*}"; DUMP="$(mktemp -d)/musica.dump"
cleanup() { psql "$E2E_PG_ADMIN_URL" -qc "DROP DATABASE IF EXISTS $SRC WITH (FORCE)" -c "DROP DATABASE IF EXISTS $DST WITH (FORCE)" >/dev/null 2>&1 || true; rm -f "$DUMP"; }
trap cleanup EXIT
psql "$E2E_PG_ADMIN_URL" -qc "CREATE DATABASE $SRC" -c "CREATE DATABASE $DST" >/dev/null
DATABASE_URL="$BASE/$SRC" npx tsx scripts/seed.ts >/dev/null
pg_dump --format=custom --no-owner --no-privileges --file "$DUMP" "$BASE/$SRC"
pg_restore --no-owner --no-privileges --exit-on-error --dbname "$BASE/$DST" "$DUMP"
# Huella por tabla: número de filas + hash del contenido ordenado.
FP="SELECT string_agg(t || ':' || n || ':' || h, E'\n' ORDER BY t) FROM (
  SELECT c.relname AS t,
    (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM %I', c.relname), false, true, '')))[1]::text AS n,
    (xpath('/row/h/text()', query_to_xml(format('SELECT md5(coalesce(string_agg(x::text, ''|'' ORDER BY x::text), '''')) AS h FROM %I x', c.relname), false, true, '')))[1]::text AS h
  FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname='public' AND c.relkind='r') q"
A="$(psql "$BASE/$SRC" -tAc "$FP")"; B="$(psql "$BASE/$DST" -tAc "$FP")"
[[ "$A" == "$B" ]] || { echo "FAIL: la restauración difiere"; diff <(echo "$A") <(echo "$B"); exit 1; }
# La app arranca sobre la base restaurada sin migraciones pendientes ni errores.
DATABASE_URL="$BASE/$DST" npx tsx scripts/app-smoke-db.ts
echo "PASS restauración idéntica en $(echo "$A" | wc -l) tablas (filas + hash de contenido)"
