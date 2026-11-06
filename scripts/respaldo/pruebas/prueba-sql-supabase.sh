#!/usr/bin/env bash
# Prueba de restaurar-en-supabase.sql sobre PostgreSQL LOCAL que imita un proyecto Supabase nuevo.
# Requiere: servidor PostgreSQL local con superusuario accesible en $ADMIN y una base origen con el esquema de Música ($ORIGEN).
# Uso: bash prueba-sql-supabase.sh <restaurar-en-supabase.sql v1.1> [restaurar-en-supabase.sql v1.0]
# Crea «aumentada» = fakeprod (preparar-entorno.sh) + 2 funciones, 1 trigger, 1 política RLS, 1 vista y un CHECK con OR.
set -euo pipefail
ADMIN="${ADMIN:-postgres://ci@127.0.0.1:5432}"; ORIGEN=aumentada; SQL11="$1"; SQL10="${2:-}"
psql "$ADMIN/postgres" -qX -c "DROP DATABASE IF EXISTS aumentada" -c "CREATE DATABASE aumentada TEMPLATE fakeprod" 2>/dev/null
psql "$ADMIN/aumentada" -qX <<'SQL'
CREATE FUNCTION public.f_toca() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.display_name := trim(NEW.display_name); RETURN NEW; END $$;
CREATE TRIGGER t_toca BEFORE UPDATE ON public.users FOR EACH ROW WHEN (OLD.display_name IS DISTINCT FROM NEW.display_name) EXECUTE FUNCTION public.f_toca();
CREATE FUNCTION public.f_sql(a int) RETURNS int LANGUAGE sql IMMUTABLE AS 'SELECT a + 1';
CREATE POLICY p_lee ON public.albums FOR SELECT TO PUBLIC USING ((title IS NOT NULL AND artist IS NOT NULL) AND true);
CREATE VIEW public.v_conteo AS SELECT count(*) AS n FROM public.albums;
ALTER TABLE public.albums ADD CONSTRAINT c_or CHECK ((title <> '' OR artist <> '') AND true);
SQL
PG="${ADMIN/\/\/*@/\/\/postgres@}"
T=$(mktemp -d); trap 'psql "$ADMIN/postgres" -qX -c "DROP DATABASE IF EXISTS emu1" -c "DROP DATABASE IF EXISTS emu2" -c "DROP DATABASE IF EXISTS emu3" -c "DROP DATABASE IF EXISTS emu4" -c "DROP ROLE IF EXISTS anon" -c "DROP ROLE IF EXISTS authenticated" -c "DROP ROLE IF EXISTS service_role" -c "DROP ROLE IF EXISTS postgres" >/dev/null 2>&1; rm -rf "${T:?}"' EXIT
psql "$ADMIN/postgres" -qX <<'SQL'
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='postgres') THEN CREATE ROLE postgres LOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF; END $$;
SQL
emular() {  # base nueva con privilegios por defecto como Supabase: globales y por esquema, más EXECUTE de fábrica para PUBLIC
  psql "$ADMIN/postgres" -qX -c "DROP DATABASE IF EXISTS $1" -c "CREATE DATABASE $1 OWNER postgres" 2>/dev/null
  psql "$ADMIN/$1" -qX <<'SQL'
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
SQL
}
partes() { sed -n '/PARTE A ·/,/PARTE B ·/p' "$1" > "$T/$2.a.sql"; sed -n '/PARTE B ·/,/PARTE C ·/p' "$1" > "$T/$2.b.sql"; sed -n '/PARTE C ·/,$p' "$1" > "$T/$2.c.sql"
            sed -n '/^-- A3\./,/^COMMIT;/p' "$1" | sed '$d' > "$T/$2.a3.sql"; }
pg_dump -d "$ADMIN/$ORIGEN" --schema=public -Fc --no-owner --no-privileges -f "$T/x.dump"
pg_restore --list "$T/x.dump" | grep -vE '^[0-9]+; [0-9]+ [0-9]+ (SCHEMA|COMMENT) - (SCHEMA )?public ' > "$T/x.lista"
restaurar() { pg_restore -d "$PG/$1" -L "$T/x.lista" --exit-on-error --single-transaction --no-owner --no-privileges "$T/x.dump"; }
c() { psql "$PG/$1" -XtA -F'=' -f "$T/v11.c.sql" | tr '\n' ' '; echo; }
partes "$SQL11" v11; [[ -n "$SQL10" ]] && partes "$SQL10" v10
echo "origen: $ORIGEN ($(psql "$ADMIN/$ORIGEN" -tAc "SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace") funciones en public)"
echo "1) sin partes A ni B:"; emular emu1; restaurar emu1; echo "   $(c emu1)"
if [[ -n "$SQL10" ]]; then
  echo "2) con v1.0 (A solo por esquema, sin PUBLIC):"; emular emu2
  psql "$PG/emu2" -Xq -v ON_ERROR_STOP=1 -f "$T/v10.a.sql" && echo "   A v1.0 pasó su propia comprobación (solo miraba pg_default_acl)"
  restaurar emu2; psql "$PG/emu2" -Xq -v ON_ERROR_STOP=1 -f "$T/v10.b.sql"; echo "   $(c emu2)"
fi
echo "3) con v1.1: A → restauración → B → C → A3 de nuevo:"; emular emu3
psql "$PG/emu3" -Xq -v ON_ERROR_STOP=1 -f "$T/v11.a.sql" && echo "   A OK (incluida la sonda de permisos efectivos)"
restaurar emu3 && echo "   restauración OK"; psql "$PG/emu3" -Xq -v ON_ERROR_STOP=1 -f "$T/v11.b.sql" && echo "   B OK"
echo "   $(c emu3)"
psql "$PG/emu3" -Xq -v ON_ERROR_STOP=1 -c 'BEGIN' -f "$T/v11.a3.sql" -c 'ROLLBACK' && echo "   A3 repetida tras restaurar: OK (objetos futuros tampoco accesibles)"
psql "$PG/emu3" -XtAc "SELECT count(*) FROM pg_class WHERE relname LIKE '__sonda%'" | sed 's/^/   restos de la sonda: /'
echo "4) la sonda A3 sola sobre un proyecto sin corregir debe detenerse:"; emular emu4
psql "$PG/emu4" -Xq -v ON_ERROR_STOP=1 -c 'BEGIN' -f "$T/v11.a3.sql" -c 'ROLLBACK' 2>&1 | grep -o 'ERROR: .*' | sed 's/^/   /' || true
echo "5) A sobre una base no vacía debe negarse:"; psql "$PG/emu3" -Xq -v ON_ERROR_STOP=1 -f "$T/v11.a.sql" 2>&1 | grep -o 'ERROR: .*' | sed 's/^/   /' || true
