#!/usr/bin/env bash
# =============================================================================================
#  Respaldo verificado de Música (Supabase → archivo cifrado con age)        versión 1.2 · 2026-11-06
#  Para Windows + WSL (Ubuntu) + Docker Desktop.
#
#  USO
#    bash respaldo-musica.sh certificado <archivo.crt>   instala el certificado raíz de Supabase (una sola vez)
#    bash respaldo-musica.sh                    hace un respaldo nuevo y lo verifica restaurándolo
#    bash respaldo-musica.sh copiar <carpeta>   copia el último respaldo verificado y comprueba la copia
#    bash respaldo-musica.sh verificar <carpeta>/musica-<fecha>.dump.age   vuelve a probar la restauración de una copia
#
#  CONEXIÓN: SSL con verificación completa (PGSSLMODE=verify-full): el servidor debe presentar un certificado
#  firmado por la raíz de Supabase instalada con «certificado» y emitido para el host del pooler; si no, no se
#  envía la contraseña ni se lee nada. El certificado se monta en los contenedores como archivo de solo lectura.
#
#  QUÉ HACE CON PRODUCCIÓN: solo LECTURA. pg_dump y las consultas de huella corren en transacciones de solo
#  lectura. No crea, cambia ni borra nada en Supabase, Vercel ni GitHub.
#
#  QUÉ COPIA: el esquema `public` completo (33 tablas, datos, índices, restricciones, RLS, secuencias,
#  historial de migraciones). Es lo necesario para recuperar los DATOS DE LA APLICACIÓN.
#  NO copia (no hace falta o no es posible con pg_dump): esquemas internos de Supabase (auth: 0 usuarios,
#  storage: sin buckets), roles, ajustes del proyecto Supabase, variables de Vercel, secretos de GitHub.
#  Esos valores debes tenerlos en tu gestor de contraseñas.
#
#  SECRETOS: la contraseña se pide sin eco; no se escribe en archivos, no aparece en la línea de comandos
#  ni en el historial. Exposición temporal (documentada): se pasa a cada contenedor de conexión con
#  «-e PGPASSWORD», así que mientras ese contenedor existe (segundos; se borra con --rm al terminar) queda
#  en su configuración y en su entorno, visible con «docker inspect» para quien controle tu Docker.
#  Por eso el script exige el motor LOCAL de Docker Desktop (no un contexto remoto) y borra la contraseña
#  de memoria antes de descifrar nada. La clave privada age vive en ~/.config/musica-respaldo (permisos 600)
#  y el script nunca la muestra. Nada se guarda en un repositorio.
#
#  RESULTADO: cada respaldo válido es una carpeta ~/musica-respaldos/musica-<fecha>/ con tres archivos
#  (.dump.age, .dump.age.sha256 e .informe.txt). La carpeta se publica de una sola vez (renombrado atómico)
#  y solo cuando todo terminó bien; mientras tanto vive oculta en «.en-curso.*».
#
#  SI ALGO FALLA: el script se detiene, explica qué hacer y deja todo limpio. Un archivo que no pasó TODAS
#  las comprobaciones nunca queda junto a los respaldos válidos (ver «fallidos/»). Producción no se toca.
# =============================================================================================
set -Eeuo pipefail
umask 077

VERSION="1.2"
PROJECT_REF="himwiqnrrsacxcyqikfa"
DB_USER="postgres.${PROJECT_REF}"
IMAGE="postgres:17"
EXPECTED_MIGRATIONS="001_init 002_half_points 003_oido 004_ficha 005_top 006_push 007_reveal_views 008_import_review_changes 009_reveal_visual_snapshot 010_departure_archive 011_membership_periods 012_import_evidence_history 013_ai_work_queue 014_ai_queue_leases 015_rating_corrections 016_reveal_progress 017_push_session"
EXPECTED_SCHEMA_FP="a1f86270da8df339c82cb99646ae62b3"   # huella v1.1 del esquema 001–017, calculada sobre una base migrada desde el código (solo informativa)
BASE_DIR="${MUSICA_RESPALDO_DIR:-$HOME/musica-respaldos}"
KEY_DIR="$HOME/.config/musica-respaldo"
KEY_FILE="$KEY_DIR/clave-privada-age.txt"
KEY_OK_MARK="$KEY_DIR/.clave-guardada-en-gestor"
CA_FILE="$KEY_DIR/supabase-ca.crt"        # certificado raíz de Supabase (público; no es un secreto)
CA_EN_CONTENEDOR="/run/musica/supabase-ca.crt"

PASO="0"; EXITO=0; DUMP_OK=0; WORK=""; RESTORE_C=""; NAME=""; ARCHIVO=""; AVISOS=()
unset PGPASSWORD 2>/dev/null || true

# ------------------------------------------------------------------ mensajes
titulo() { printf '\n=== %s ===\n' "$*"; }
paso()   { PASO="$1"; printf '\n[%s] %s\n' "$1" "$2"; }
ok()     { printf '   ✔ %s\n' "$*"; }
info()   { printf '     %s\n' "$*"; }
aviso()  { printf '   ! AVISO: %s\n' "$*"; AVISOS+=("$*"); }
fallo()  {
  trap - ERR
  printf '\n✖ FALLO en el paso %s: %s\n' "$PASO" "$1" >&2
  [[ -n "${2:-}" ]] && printf '  Qué hacer: %s\n' "$2" >&2
  exit 1
}
TRAMPA='fallo "error inesperado en la línea $LINENO" "No se guardó ningún respaldo como válido. Copia este mensaje (no contiene secretos) y envíamelo."'
# shellcheck disable=SC2064  # TRAMPA ya contiene $LINENO literal; se evalúa al dispararse
trap "$TRAMPA" ERR
pausar_trampa()  { trap - ERR; set +e; }        # para tuberías cuyo resultado se revisa a mano (PIPESTATUS)
# shellcheck disable=SC2064
reanudar_trampa() { set -e; trap "$TRAMPA" ERR; }

limpiar() {
  local rc=$?
  set +e; trap - ERR
  unset PGPASSWORD
  if [[ -n "$RESTORE_C" ]]; then docker rm -f -v "$RESTORE_C" >/dev/null 2>&1; fi
  if [[ "$EXITO" != 1 && -n "$WORK" && -d "$WORK" ]]; then
    if [[ "$DUMP_OK" == 1 && -n "$ARCHIVO" && -s "$ARCHIVO" ]]; then
      mkdir -p "$BASE_DIR/fallidos"
      mv "$ARCHIVO" "$BASE_DIR/fallidos/$NAME.NO-VERIFICADO.dump.age"
      printf '\n  El archivo cifrado quedó en %s/fallidos/ marcado NO-VERIFICADO.\n  NO lo cuentes como respaldo. Sirve solo para diagnosticar.\n' "$BASE_DIR" >&2
    fi
  fi
  [[ -n "$WORK" && -d "$WORK" ]] && rm -rf "$WORK"
  if [[ "$EXITO" == 1 ]]; then
    printf '\n✔ TERMINADO CON ÉXITO.\n'
  elif [[ $rc -ne 0 ]]; then
    printf '\n✖ TERMINADO CON FALLO. No hay respaldo nuevo válido. Producción no fue modificada.\n' >&2
  fi
}
trap limpiar EXIT
trap 'fallo "interrumpido por el usuario"' INT TERM

# ------------------------------------------------------------------ utilidades
docker_local() {  # El cliente debe hablar con el motor LOCAL de Docker Desktop, nunca con un contexto o host remoto.
  local ctx ep os
  [[ -z "${DOCKER_HOST:-}" || "${DOCKER_HOST}" == unix://* ]] || fallo "DOCKER_HOST apunta a un motor remoto ($DOCKER_HOST)" "Ejecuta «unset DOCKER_HOST» y vuelve a intentarlo."
  ctx="$(docker context show 2>/dev/null)" || fallo "no se pudo leer el contexto de Docker" "Abre Docker Desktop y vuelve a ejecutar."
  ep="$(docker context inspect --format '{{.Endpoints.docker.Host}}' "$ctx" 2>/dev/null)" || fallo "no se pudo leer el contexto «$ctx»" "Ejecuta «docker context use default» y vuelve a intentarlo."
  [[ -z "${DOCKER_HOST:-}" ]] || ep="$DOCKER_HOST"
  [[ "$ep" == unix://* ]] || fallo "Docker usa un motor remoto ($ctx → $ep)" "Ejecuta «docker context use default» (motor local de Docker Desktop) y vuelve a intentarlo."
  os="$(docker info --format '{{.OperatingSystem}}' 2>/dev/null)" || fallo "Docker no responde desde WSL" "Abre Docker Desktop, espera a que diga «Engine running» y activa la integración con tu distribución WSL."
  [[ "$os" == *"Docker Desktop"* ]] || fallo "el motor de Docker no es Docker Desktop («$os»)" "Usa Docker Desktop con la integración WSL activada."
  DOCKER_ORIGEN="contexto $ctx · $ep · $os"
}
ca_valida() {  # $1: archivo. Debe ser UN certificado X.509 en PEM, de autoridad (CA:TRUE), vigente y sin clave privada.
  local f="$1" n
  [[ -s "$f" ]] || return 1
  grep -q 'PRIVATE KEY' "$f" && return 1
  n="$(grep -c -- '-----BEGIN CERTIFICATE-----' "$f" || true)"; [[ "$n" == 1 ]] || return 1
  openssl x509 -in "$f" -noout 2>/dev/null || return 1
  openssl x509 -in "$f" -noout -ext basicConstraints 2>/dev/null | grep -q 'CA:TRUE' || return 1
  openssl x509 -in "$f" -noout -checkend 0 >/dev/null 2>&1 || return 1
}
ca_huella() { openssl x509 -in "$1" -noout -fingerprint -sha256 | cut -d= -f2; }
en_repo_git() { command -v git >/dev/null 2>&1 && git -C "$1" rev-parse --is-inside-work-tree >/dev/null 2>&1; }
major_de()    { grep -oE '[0-9]+' <<<"$1" | head -1; }

prod_sql() {  # $1: archivo SQL. Solo lectura, a través del Session pooler (IPv4), SSL verify-full con la raíz de Supabase.
  # -e PGPASSWORD pasa el valor desde este proceso: no queda en la línea de comandos, pero sí en la
  # configuración del contenedor mientras exista (--rm lo elimina al terminar). Ver cabecera.
  { printf 'BEGIN TRANSACTION READ ONLY;\n'; cat "$1"; printf '\nCOMMIT;\n'; } |
  docker run --rm -i --mount "type=bind,src=$CA_FILE,dst=$CA_EN_CONTENEDOR,readonly" \
    -e PGPASSWORD -e PGSSLMODE=verify-full -e PGSSLROOTCERT="$CA_EN_CONTENEDOR" -e PGCONNECT_TIMEOUT=15 -e PGAPPNAME=musica-respaldo-lectura "$IMAGE" \
    psql -h "$DB_HOST" -p 5432 -U "$DB_USER" -d postgres -X -q -t -A -F '|' -v ON_ERROR_STOP=1
}
local_sql() { # $1: archivo SQL. Solo dentro del contenedor aislado (sin red), por socket local.
  docker exec -i "$RESTORE_C" psql -U postgres -d postgres -X -q -t -A -F '|' -v ON_ERROR_STOP=1 < "$1"
}

escribir_sql() {  # Crea en $WORK los SQL de verificación (el mismo texto se usa en producción y en la copia).
  cat > "$WORK/conexion.sql" <<'SQL'
SELECT current_user, current_setting('server_version_num'),
       (SELECT count(*) FROM pg_tables WHERE schemaname='public'),
       (SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename='schema_migrations');
SQL
  cat > "$WORK/migraciones.sql" <<'SQL'
SELECT string_agg(id, ' ' ORDER BY id) FROM public.schema_migrations;
SQL
  # Dependencias de public hacia otros esquemas o extensiones: deben ser 0 filas para restaurar en un PostgreSQL limpio.
  cat > "$WORK/dependencias.sql" <<'SQL'
WITH dep AS (
  SELECT (pg_identify_object(d.classid, d.objid, d.objsubid)).identity          AS objeto,
         (pg_identify_object(d.classid, d.objid, d.objsubid)).type              AS tipo,
         (pg_identify_object(d.refclassid, d.refobjid, d.refobjsubid)).type     AS ref_tipo,
         (pg_identify_object(d.refclassid, d.refobjid, d.refobjsubid)).schema   AS ref_esquema,
         (pg_identify_object(d.refclassid, d.refobjid, d.refobjsubid)).identity AS ref_objeto
  FROM pg_depend d
  WHERE d.classid IN ('pg_class'::regclass,'pg_attrdef'::regclass,'pg_constraint'::regclass,'pg_proc'::regclass,
                      'pg_type'::regclass,'pg_trigger'::regclass,'pg_rewrite'::regclass,'pg_policy'::regclass))
SELECT 'dependencia', tipo||' '||objeto, ref_tipo||' '||ref_objeto FROM dep
 WHERE (objeto LIKE 'public.%' OR objeto LIKE '% on public.%' OR objeto LIKE 'for public.%')
   AND (ref_tipo = 'extension' OR coalesce(ref_esquema,'') NOT IN ('','public','pg_catalog','information_schema','pg_toast'))
UNION ALL
SELECT 'miembro de extensión', (pg_identify_object(d.classid, d.objid, 0)).identity, e.extname
  FROM pg_depend d JOIN pg_extension e ON d.refclassid='pg_extension'::regclass AND d.refobjid=e.oid AND d.deptype='e'
 WHERE (pg_identify_object(d.classid, d.objid, 0)).schema = 'public'
UNION ALL
SELECT 'tipo de columna', c.relname||'.'||a.attname, tn.nspname||'.'||t.typname
  FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
  JOIN pg_type t ON t.oid=a.atttypid JOIN pg_namespace tn ON tn.oid=t.typnamespace
 WHERE n.nspname='public' AND a.attnum>0 AND NOT a.attisdropped AND tn.nspname NOT IN ('public','pg_catalog')
ORDER BY 1,2;
SQL
  # Huella del esquema: columnas (tipo, nulos, valor por defecto), índices, restricciones con su nombre,
  # definiciones completas de triggers, cuerpos de funciones, vistas y políticas RLS (con sus expresiones).
  # Normalización mínima: espacios repetidos → uno. Solo en restricciones CHECK sin OR se quitan paréntesis,
  # porque PostgreSQL reescribe «(a AND b) AND c» como «a AND b AND c» al restaurar (comprobado).
  cat > "$WORK/huella_esquema.sql" <<'SQL'
SELECT md5(string_agg(md5(line), ',' ORDER BY md5(line) COLLATE "C")), count(*) FROM (
 SELECT regexp_replace(line0, '\s+', ' ', 'g') AS line FROM (
 SELECT 'COL '||table_name||'.'||column_name||' '||data_type||' null='||is_nullable||' def='||coalesce(column_default,'') AS line0
   FROM information_schema.columns WHERE table_schema='public'
 UNION ALL SELECT 'IDX '||tablename||' '||regexp_replace(indexdef,'^CREATE (UNIQUE )?INDEX \S+ ON public\.\S+ ','\1')
   FROM pg_indexes WHERE schemaname='public'
 UNION ALL SELECT 'CON '||conrelid::regclass::text||' '||conname||' '||contype::text||' '||
        CASE WHEN contype='c' AND pg_get_constraintdef(oid) !~* '\mOR\M' THEN regexp_replace(pg_get_constraintdef(oid), '[()]', '', 'g')
             ELSE pg_get_constraintdef(oid) END
   FROM pg_constraint WHERE connamespace='public'::regnamespace
 UNION ALL SELECT 'TRG '||pg_get_triggerdef(t.oid)
   FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.relnamespace='public'::regnamespace AND NOT t.tgisinternal
 UNION ALL SELECT 'FN '||p.oid::regprocedure::text||' '||CASE WHEN p.prokind IN ('f','p') THEN pg_get_functiondef(p.oid) ELSE p.prokind::text END
   FROM pg_proc p WHERE p.pronamespace='public'::regnamespace
 UNION ALL SELECT 'VIEW '||c.relname||' '||c.relkind::text||' '||pg_get_viewdef(c.oid)
   FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind IN ('v','m')
 UNION ALL SELECT 'POL '||c.relname||' '||p.polname||' '||p.polcmd::text||' '||p.polpermissive::text||' '||
        coalesce((SELECT string_agg(CASE WHEN r=0 THEN 'public' ELSE r::regrole::text END, ',' ORDER BY 1) FROM unnest(p.polroles) r),'')||
        ' using='||coalesce(pg_get_expr(p.polqual, p.polrelid),'')||' check='||coalesce(pg_get_expr(p.polwithcheck, p.polrelid),'')
   FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid WHERE c.relnamespace='public'::regnamespace
 UNION ALL SELECT 'RLS '||relname||' '||relrowsecurity::text||' force='||relforcerowsecurity::text
   FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p')
 ) y) x;
SQL
  # Por tabla: número de filas y huella md5 del contenido completo, ordenado. Mismo resultado ⇒ mismos datos.
  cat > "$WORK/datos.sql" <<'SQL'
SET TimeZone = 'UTC';
SELECT c.relname,
 (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM public.%I', c.relname), false, true, '')))[1]::text::bigint,
 (xpath('/row/h/text()', query_to_xml(format('SELECT md5(coalesce(string_agg(t::text, ''|'' ORDER BY t::text COLLATE "C"), '''')) AS h FROM public.%I t', c.relname), false, true, '')))[1]::text
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' ORDER BY 1;
SQL
  # Aislamiento de la base local: sin conexión TCP, sin roles de Supabase y vacía antes de restaurar.
  cat > "$WORK/aislamiento.sql" <<'SQL'
SELECT coalesce(host(inet_server_addr()),'socket-local'),
       (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role','supabase_admin','authenticator')),
       (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace);
SQL
  # Integridad y funcionamiento de la copia restaurada. Formato: chequeo|OK, AVISO o FALLO|detalle.
  cat > "$WORK/integridad.sql" <<'SQL'
SELECT 'restricciones_validadas', CASE WHEN n=0 THEN 'OK' ELSE 'FALLO' END, n||' sin validar'
  FROM (SELECT count(*) n FROM pg_constraint WHERE connamespace='public'::regnamespace AND NOT convalidated) x
UNION ALL
SELECT 'rls_en_todas_las_tablas', CASE WHEN n=0 THEN 'OK' ELSE 'FALLO' END, n||' tablas sin RLS'
  FROM (SELECT count(*) n FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r' AND NOT relrowsecurity) x
UNION ALL
SELECT 'indices_validos', CASE WHEN n=0 THEN 'OK' ELSE 'FALLO' END, n||' índices inválidos'
  FROM (SELECT count(*) n FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid WHERE c.relnamespace='public'::regnamespace AND NOT (i.indisvalid AND i.indisready)) x
UNION ALL
SELECT 'secuencias_al_dia', CASE WHEN n=0 THEN 'OK' ELSE 'FALLO' END, n||' secuencias por detrás de sus datos'
  FROM (SELECT count(*) n FROM (
    SELECT (xpath('/row/m/text()', query_to_xml(format('SELECT coalesce(max(%I),0) AS m FROM public.%I', a.attname, t.relname), false, true, '')))[1]::text::numeric AS maxv,
           (xpath('/row/l/text()', query_to_xml(format('SELECT CASE WHEN is_called THEN last_value ELSE last_value-1 END AS l FROM public.%I', s.relname), false, true, '')))[1]::text::numeric AS lastv
    FROM pg_class s JOIN pg_depend d ON d.objid=s.oid AND d.classid='pg_class'::regclass AND d.refclassid='pg_class'::regclass AND d.deptype IN ('a','i')
    JOIN pg_class t ON t.oid=d.refobjid JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=d.refobjsubid
    WHERE s.relkind='S' AND s.relnamespace='public'::regnamespace) q WHERE maxv > lastv) x
UNION ALL
SELECT 'contrasenas_argon2', CASE WHEN n=0 THEN 'OK' ELSE 'FALLO' END, n||' usuarios con hash no reconocido'
  FROM (SELECT count(*) n FROM users WHERE coalesce(password_hash,'') !~ '^\$argon2') x
UNION ALL
SELECT 'clave_push_vapid', CASE WHEN n=1 THEN 'OK' ELSE 'AVISO' END, n||' clave(s) vapid en app_kv'
  FROM (SELECT count(*) n FROM app_kv WHERE key='vapid') x
UNION ALL
SELECT 'consulta_funcional_clubes', 'OK', count(*)||' clubes; '||coalesce(sum(miembros),0)||' membresías; '||coalesce(sum(ciclos),0)||' ciclos; '||coalesce(sum(resenas),0)||' reseñas'
  FROM (SELECT g.id,
          (SELECT count(*) FROM memberships m WHERE m.group_id=g.id) miembros,
          (SELECT count(*) FROM cycles c WHERE c.group_id=g.id) ciclos,
          (SELECT count(*) FROM reviews r JOIN cycles c ON c.id=r.cycle_id WHERE c.group_id=g.id) resenas
        FROM groups g) x
UNION ALL
SELECT 'consulta_funcional_revelaciones', 'OK', count(*)||' ciclos revelados con promedio calculable'
  FROM (SELECT c.id, avg(r.rating) FROM cycles c JOIN reviews r ON r.cycle_id=c.id
        WHERE c.status='revealed' AND r.submitted_at IS NOT NULL GROUP BY c.id) x
ORDER BY 1;
SQL
}

# ------------------------------------------------------------------ pasos comunes
preparar() {
  paso 1 "Comprobando herramientas"
  [[ "${BASH_VERSINFO[0]}" -ge 4 ]] || fallo "se necesita bash 4 o superior" "Ejecuta el script dentro de WSL (Ubuntu): bash respaldo-musica.sh"
  grep -qi microsoft /proc/version 2>/dev/null && ok "WSL detectado" || aviso "no parece WSL; el procedimiento está pensado para WSL, pero puede funcionar igual"
  local f; for f in docker age age-keygen sha256sum awk grep sed mktemp openssl; do
    command -v "$f" >/dev/null 2>&1 || fallo "falta el programa «$f»" "Instálalo en WSL: sudo apt update && sudo apt install -y age coreutils gawk openssl. Docker: abre Docker Desktop → Settings → Resources → WSL integration → activa tu Ubuntu."
  done
  docker_local   # primero: no hablar con ningún motor que no sea el local
  ok "docker, age y sha256sum disponibles; motor local: $DOCKER_ORIGEN"
  if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
    info "Descargando la imagen $IMAGE (una sola vez)…"
    docker pull -q "$IMAGE" >/dev/null || fallo "no se pudo descargar $IMAGE" "Revisa tu conexión a internet y vuelve a ejecutar."
  fi
  CLIENT_VER="$(docker run --rm --network none "$IMAGE" pg_dump --version)" || fallo "la imagen $IMAGE no funciona" "Borra la imagen (docker rmi $IMAGE) y vuelve a ejecutar."
  IMAGE_DIGEST="$(docker image inspect --format '{{index .RepoDigests 0}}' "$IMAGE" 2>/dev/null || echo desconocido)"
  ok "herramientas de PostgreSQL: $CLIENT_VER"
  mkdir -p "$BASE_DIR"; chmod 700 "$BASE_DIR"
  en_repo_git "$BASE_DIR" && fallo "la carpeta de respaldos $BASE_DIR está dentro de un repositorio git" "Usa una carpeta fuera de cualquier repositorio (por defecto ~/musica-respaldos)."
  WORK="$(mktemp -d "$BASE_DIR/.en-curso.XXXXXX")"
  escribir_sql
  ok "carpeta de respaldos: $BASE_DIR"
}

clave() {  # $1 = "crear" (respaldo nuevo) o "usar" (verificar)
  paso 2 "Clave de cifrado age"
  mkdir -p "$KEY_DIR"; chmod 700 "$KEY_DIR"
  en_repo_git "$KEY_DIR" && fallo "la carpeta de la clave está dentro de un repositorio git" "Mueve la clave fuera de cualquier repositorio."
  if [[ ! -f "$KEY_FILE" ]]; then
    [[ "$1" == "crear" ]] || fallo "no existe la clave privada en $KEY_FILE" "Para verificar una copia necesitas la clave original: recupérala de tu gestor de contraseñas y guárdala en ese archivo (permisos 600)."
    age-keygen -o "$KEY_FILE" 2>/dev/null; chmod 600 "$KEY_FILE"
    titulo "CLAVE NUEVA CREADA — GUÁRDALA ANTES DE SEGUIR"
    info "Archivo: $KEY_FILE   (el script nunca muestra su contenido)"
    info "1. Ábrela solo en tu equipo:  notepad.exe \"\$(wslpath -w $KEY_FILE)\""
    info "2. Copia TODO el texto a una nota segura de tu gestor de contraseñas (título: «Música – clave de respaldos age»)."
    info "3. Cierra el Bloc de notas SIN guardar en otra ubicación. No la envíes por chat ni la subas a GitHub."
    info "4. Opcional: imprímela y guárdala en papel."
    info "Sin esta clave los respaldos NO se pueden abrir. Cuando la tengas guardada, ejecuta otra vez el script."
    EXITO=1; trap - EXIT; rm -rf "$WORK"; exit 0
  fi
  chmod 600 "$KEY_FILE"
  AGE_PUB="$(age-keygen -y "$KEY_FILE" 2>/dev/null)" || fallo "la clave $KEY_FILE no es válida" "Recupera la clave correcta desde tu gestor de contraseñas."
  if [[ "$1" == "crear" && ! -f "$KEY_OK_MARK" ]]; then
    printf '   ¿Ya guardaste la clave privada en tu gestor de contraseñas? Escribe SI para continuar: '
    local r; read -r r
    [[ "$r" == "SI" ]] || fallo "la clave aún no está guardada fuera de esta computadora" "Guárdala (ver instrucciones de creación) y vuelve a ejecutar."
    : > "$KEY_OK_MARK"
  fi
  ok "clave lista (pública: ${AGE_PUB:0:12}…; la privada no se muestra)"
}

base_local() {
  paso 8 "Base local aislada para la prueba de restauración"
  docker_local   # se repite justo antes de descifrar datos
  RESTORE_C="musica-restore-$(date -u +%Y%m%d%H%M%S)-$$"
  docker run -d --name "$RESTORE_C" --network none -e POSTGRES_HOST_AUTH_METHOD=trust "$IMAGE" >/dev/null \
    || fallo "no se pudo crear el contenedor local" "Revisa que Docker Desktop esté funcionando."
  # Disponibilidad real: la imagen termina su inicialización (y reinicia el servidor) antes de aceptar trabajo.
  local i listo=0
  for i in $(seq 1 90); do
    [[ "$(docker inspect -f '{{.State.Running}}' "$RESTORE_C" 2>/dev/null)" == "true" ]] || break
    if [[ "$(docker logs "$RESTORE_C" 2>&1 | grep -c 'PostgreSQL init process complete' || true)" -ge 1 ]] \
       && docker exec "$RESTORE_C" pg_isready -U postgres -d postgres -q >/dev/null 2>&1 \
       && [[ "$(docker exec "$RESTORE_C" psql -U postgres -d postgres -X -q -t -A -c 'SELECT 1' 2>/dev/null || true)" == 1 ]]; then
      listo=1; break
    fi
    sleep 1
  done
  [[ "$listo" == 1 ]] || { docker logs --tail 20 "$RESTORE_C" >&2 2>&1 || true; fallo "PostgreSQL local no quedó disponible en 90 s" "Reinicia Docker Desktop y vuelve a ejecutar."; }
  ok "PostgreSQL local listo en ${i} s"
  # Aislamiento: el contenedor no tiene red, no publica puertos y no es Supabase.
  [[ "$(docker inspect -f '{{.HostConfig.NetworkMode}}' "$RESTORE_C")" == "none" ]] || fallo "el contenedor local tiene red" "No continúes; envíame este mensaje."
  [[ "$(docker inspect -f '{{len .NetworkSettings.Ports}}' "$RESTORE_C")" == "0" ]] || fallo "el contenedor local publica puertos" "No continúes; envíame este mensaje."
  [[ -z "${PGPASSWORD:-}" ]] || fallo "la contraseña de producción seguía cargada" "No continúes; envíame este mensaje."
  local a; a="$(local_sql "$WORK/aislamiento.sql")" || fallo "no se pudo consultar la base local" "Envíame este mensaje."
  IFS='|' read -r A_HOST A_ROLES A_OBJ <<<"$a"
  [[ "$A_HOST" == "socket-local" && "$A_ROLES" == "0" && "$A_OBJ" == "0" ]] \
    || fallo "la base de prueba no es la base local vacía esperada ($a)" "No continúes; envíame este mensaje."
  ok "aislada: sin red, sin puertos, sin roles de Supabase, vacía; contraseña de producción ya borrada de memoria"
}

restaurar_y_verificar() {  # $1: archivo .age. Deja en $WORK: toc.txt, restaurado_*.txt
  local f="$1"
  paso 7 "Lectura del archivo cifrado"
  local st
  pausar_trampa
  age -d -i "$KEY_FILE" "$f" | docker run --rm -i --network none "$IMAGE" pg_restore --list > "$WORK/toc.txt" 2>"$WORK/toc.err"
  st=("${PIPESTATUS[@]}"); reanudar_trampa
  [[ "${st[0]}" == 0 ]] || fallo "no se pudo descifrar el archivo" "O la clave no es la correcta (compara $KEY_FILE con la de tu gestor) o el archivo está dañado (prueba otra copia)."
  [[ "${st[1]}" == 0 ]] || fallo "el archivo descifrado no es un respaldo legible ($(tail -1 "$WORK/toc.err"))" "El archivo está dañado o incompleto. Usa otra copia."
  TOC_TABLAS="$(grep -cE '^[0-9]+; [0-9]+ [0-9]+ TABLE DATA public ' "$WORK/toc.txt" || true)"
  ok "descifrado y legible: $TOC_TABLAS tablas con datos en el índice"
  # La base local ya trae el esquema public: se omite su CREATE/COMMENT (lo demás se restaura tal cual).
  grep -vE '^[0-9]+; [0-9]+ [0-9]+ (SCHEMA|COMMENT) - (SCHEMA )?public ' "$WORK/toc.txt" > "$WORK/lista.txt"

  base_local

  paso 9 "Restauración de prueba (todo o nada)"
  # La lista (solo nombres de objetos, sin datos) se escribe con el mismo usuario que ejecutará pg_restore.
  docker exec -i "$RESTORE_C" sh -c 'cat > /tmp/lista.txt' < "$WORK/lista.txt" || fallo "no se pudo preparar la lista de restauración" "Envíame este mensaje."
  pausar_trampa
  age -d -i "$KEY_FILE" "$f" | docker exec -i "$RESTORE_C" pg_restore -U postgres -d postgres -L /tmp/lista.txt \
      --exit-on-error --single-transaction --no-owner --no-privileges 2>"$WORK/restore.err"
  st=("${PIPESTATUS[@]}"); reanudar_trampa
  [[ "${st[0]}" == 0 && "${st[1]}" == 0 ]] || fallo "la restauración falló: $(tail -3 "$WORK/restore.err" | tr '\n' ' ')" "El respaldo no es recuperable tal cual. Envíame este mensaje."
  ok "restaurado sin errores en una sola transacción"

  paso 10 "Comprobaciones sobre la copia restaurada"
  local q="las consultas de verificación fallaron sobre la copia" h="La copia no es utilizable tal cual. Envíame este mensaje."
  R_MIG="$(local_sql "$WORK/migraciones.sql")" || fallo "$q (migraciones)" "$h"
  R_FP="$(local_sql "$WORK/huella_esquema.sql")" || fallo "$q (esquema)" "$h"
  local_sql "$WORK/datos.sql" > "$WORK/restaurado_datos.txt" || fallo "$q (datos)" "$h"
  local_sql "$WORK/integridad.sql" > "$WORK/integridad.txt" || fallo "$q (integridad)" "$h"
  R_TABLAS="$(grep -c . "$WORK/restaurado_datos.txt" || true)"
  [[ "$R_TABLAS" == "$TOC_TABLAS" ]] || fallo "la copia tiene $R_TABLAS tablas pero el índice indica $TOC_TABLAS" "Envíame este mensaje."
  ok "$R_TABLAS tablas restauradas"
  local l c e d
  while IFS='|' read -r c e d; do
    case "$e" in
      OK)    ok "$c: $d" ;;
      AVISO) aviso "$c: $d" ;;
      *)     fallo "$c: $d" "La copia no es coherente. Envíame este mensaje." ;;
    esac
  done < "$WORK/integridad.txt"
}

informe_cabecera() {
  {
    echo "Informe de respaldo de Música (sin secretos)"
    echo "script_version=$VERSION"
    echo "fecha_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    echo "proyecto=$PROJECT_REF"
    echo "imagen=$IMAGE ($IMAGE_DIGEST)"
    echo "cliente=$CLIENT_VER"
    echo "ssl=verify-full · certificado raíz sha256=${CA_SHA256:-}"
  } > "$WORK/informe.txt"
}

# ------------------------------------------------------------------ modo: respaldo nuevo
respaldo() {
  titulo "Respaldo de Música · versión $VERSION · solo lectura sobre producción"
  preparar
  clave crear

  paso 3 "Conexión de solo lectura a producción (Session pooler, IPv4, SSL verify-full)"
  ca_valida "$CA_FILE" || fallo "falta o no es válido el certificado raíz de Supabase ($CA_FILE)" \
    "Descárgalo en Supabase → proyecto «música» → Database Settings → SSL Configuration → Download certificate, y ejecuta: bash respaldo-musica.sh certificado \"/mnt/c/Users/<TU_USUARIO>/Downloads/prod-ca-2021.crt\""
  CA_SHA256="$(ca_huella "$CA_FILE")"
  ok "certificado raíz instalado (SHA-256 ${CA_SHA256:0:23}…)"
  info "En Supabase: proyecto «música» → Connect → «Session pooler». Copia SOLO el host (aws-…pooler.supabase.com)."
  info "No uses la conexión directa (solo IPv6) ni el Transaction pooler (puerto 6543)."
  printf '   Host del Session pooler: '; read -r DB_HOST
  DB_HOST="${DB_HOST//[[:space:]]/}"
  [[ "$DB_HOST" =~ ^aws-[0-9]+-[a-z]+-[a-z]+-[0-9]+\.pooler\.supabase\.com$ ]] \
    || fallo "«$DB_HOST» no es un host del Session pooler" "Debe tener la forma aws-0-sa-east-1.pooler.supabase.com (sin usuario, contraseña ni puerto)."
  printf '   Contraseña de la base de datos (no se verá al escribir): '; read -rs PGPASSWORD; echo
  [[ -n "$PGPASSWORD" ]] || fallo "contraseña vacía" "Vuelve a ejecutar e introduce la contraseña de la base."
  export PGPASSWORD
  local c
  if ! c="$(prod_sql "$WORK/conexion.sql" 2>"$WORK/conexion.err")"; then
    if grep -qiE 'certificate|SSL|host name' "$WORK/conexion.err"; then
      fallo "el servidor no demostró su identidad: $(grep -m1 -iE 'certificate|SSL|host name' "$WORK/conexion.err")" \
            "No continúes. Comprueba que el certificado es el del proyecto «música» y que el host es el del Session pooler. Si coincide y sigue fallando, envíame este mensaje."
    fi
    fallo "no se pudo conectar: $(grep -m1 -E 'FATAL|error' "$WORK/conexion.err" | sed 's/password=[^ ]*//')" \
          "Revisa host y contraseña. NO restablezcas la contraseña de la base: rompería la app en producción. Si no la tienes, detente y avísame."
  fi
  IFS='|' read -r P_USER P_VERNUM P_TABLAS P_MIG <<<"$c"
  P_MAJOR=$(( P_VERNUM / 10000 )); C_MAJOR="$(major_de "$CLIENT_VER")"
  [[ "$P_MIG" == 1 ]] || fallo "no existe public.schema_migrations: no parece la base de Música" "Comprueba que elegiste el proyecto «música»."
  (( C_MAJOR >= P_MAJOR )) || fallo "pg_dump $C_MAJOR es más antiguo que el servidor $P_MAJOR" "Avísame para actualizar la imagen del script."
  ok "conectado como $P_USER · servidor PostgreSQL $P_MAJOR · $P_TABLAS tablas en public"
  [[ "$P_MAJOR" == 17 ]] || aviso "se esperaba PostgreSQL 17 en producción y hay $P_MAJOR"

  paso 4 "Dependencias externas y huellas de producción (antes)"
  local q="una consulta de lectura en producción falló" h="Vuelve a intentarlo; si se repite, envíame este mensaje. No se guardó nada."
  local deps; deps="$(prod_sql "$WORK/dependencias.sql")" || fallo "$q (dependencias)" "$h"
  if [[ -n "$deps" ]]; then
    printf '%s\n' "$deps" | head -20 | sed 's/^/     /'
    fallo "public depende de $(grep -c . <<<"$deps") objetos de otros esquemas o extensiones" "No se puede garantizar la restauración en una base limpia. Envíame la lista anterior (no contiene datos personales)."
  fi
  ok "sin dependencias de extensiones ni de otros esquemas"
  P_MIGS="$(prod_sql "$WORK/migraciones.sql")" || fallo "$q (migraciones)" "$h"
  P_FP="$(prod_sql "$WORK/huella_esquema.sql")" || fallo "$q (huella del esquema)" "$h"
  prod_sql "$WORK/datos.sql" > "$WORK/antes.txt" || fallo "$q (huella de datos)" "$h"
  ok "migraciones: $(wc -w <<<"$P_MIGS") · huella del esquema: ${P_FP%%|*} (${P_FP##*|} elementos)"
  [[ "$P_MIGS" == "$EXPECTED_MIGRATIONS" ]] || aviso "las migraciones de producción no son exactamente 001–017; revisa el informe"
  [[ "${P_FP%%|*}" == "$EXPECTED_SCHEMA_FP" ]] || aviso "la huella del esquema cambió desde el 2026-11-05 (esperable si hubo migraciones nuevas)"

  paso 5 "Respaldo cifrado (pg_dump → age, sin datos sin cifrar en disco)"
  NAME="musica-$(date -u +%Y%m%dT%H%M%SZ)"
  local st
  pausar_trampa
  docker run --rm --mount "type=bind,src=$CA_FILE,dst=$CA_EN_CONTENEDOR,readonly" \
      -e PGPASSWORD -e PGSSLMODE=verify-full -e PGSSLROOTCERT="$CA_EN_CONTENEDOR" -e PGCONNECT_TIMEOUT=15 -e PGAPPNAME=musica-respaldo "$IMAGE" \
      pg_dump -h "$DB_HOST" -p 5432 -U "$DB_USER" -d postgres \
      --schema=public --format=custom --no-owner --no-privileges --lock-wait-timeout=30s 2>"$WORK/pg_dump.err" \
    | age -r "$AGE_PUB" -o "$WORK/respaldo.age.parcial"
  st=("${PIPESTATUS[@]}"); reanudar_trampa
  [[ "${st[0]}" == 0 ]] || fallo "pg_dump falló: $(tail -2 "$WORK/pg_dump.err" | tr '\n' ' ')" "No se guardó nada. Vuelve a intentarlo; si se repite, envíame este mensaje."
  [[ "${st[1]}" == 0 ]] || fallo "el cifrado con age falló" "No se guardó nada. Comprueba la clave y vuelve a intentarlo."
  [[ -s "$WORK/respaldo.age.parcial" ]] || fallo "el archivo cifrado quedó vacío" "No se guardó nada. Vuelve a intentarlo."
  mv "$WORK/respaldo.age.parcial" "$WORK/respaldo.age"; ARCHIVO="$WORK/respaldo.age"; DUMP_OK=1
  ok "archivo cifrado creado ($(du -h "$WORK/respaldo.age" | cut -f1)); aún NO verificado"

  paso 6 "Huellas de producción (después) y cierre de la conexión"
  prod_sql "$WORK/datos.sql" > "$WORK/despues.txt" || fallo "no se pudo tomar la huella posterior en producción" "El archivo se descarta por precaución. Vuelve a intentarlo."
  unset PGPASSWORD DB_HOST
  ok "contraseña borrada de memoria; desde aquí no hay conexión con producción"

  restaurar_y_verificar "$WORK/respaldo.age"
  [[ "$R_MIG" == "$P_MIGS" ]] || fallo "las migraciones restauradas no coinciden con producción" "Envíame este mensaje."
  ok "migraciones idénticas a producción"
  [[ "$R_FP" == "$P_FP" ]] || fallo "la huella del esquema restaurado (${R_FP%%|*}) no coincide con producción (${P_FP%%|*})" "Envíame este mensaje."
  ok "esquema idéntico a producción (huella ${R_FP%%|*})"

  # Datos: una tabla que no cambió entre «antes» y «después» debe coincidir exactamente con la copia.
  local resumen
  resumen="$(awk -F'|' '
    FNR==1 { f++ }
    f==1 { a[$1]=$2"|"$3; next } f==2 { b[$1]=$2"|"$3; next }
    { r=$2"|"$3; seen[$1]=1
      if (!($1 in a)) { print "FALLO|"$1"|no existe en producción"; next }
      if (a[$1]==b[$1]) { if (r==a[$1]) ok++; else print "FALLO|"$1"|filas o contenido distintos" }
      else if (r==a[$1] || r==b[$1]) ok++
      else print "AVISO|"$1"|cambió mientras se hacía el respaldo; no comparable" }
    END { for (t in a) if (!(t in seen)) print "FALLO|"t"|falta en la copia"; print "RESUMEN|"ok }
  ' "$WORK/antes.txt" "$WORK/despues.txt" "$WORK/restaurado_datos.txt")" || fallo "no se pudo comparar los datos" "Envíame este mensaje."
  local tipo t det
  while IFS='|' read -r tipo t det; do
    case "$tipo" in
      FALLO)   fallo "datos de la tabla $t: $det" "La copia no refleja producción. Envíame este mensaje." ;;
      AVISO)   aviso "tabla $t: $det" ;;
      RESUMEN) ok "$t de $R_TABLAS tablas con filas y contenido idénticos a producción" ;;
    esac
  done <<<"$resumen"

  paso 11 "Publicando el respaldo verificado (los tres archivos de una vez)"
  # Se prepara todo en una carpeta dentro de .en-curso (mismo disco) y se publica con un solo renombrado.
  local pub="$WORK/$NAME" dest="$BASE_DIR/$NAME"
  [[ ! -e "$dest" ]] || fallo "ya existe $dest" "Espera un minuto y vuelve a ejecutar."
  mkdir "$pub"
  mv "$WORK/respaldo.age" "$pub/$NAME.dump.age"; ARCHIVO="$pub/$NAME.dump.age"
  ( cd "$pub" && sha256sum "$NAME.dump.age" > "$NAME.dump.age.sha256" && sha256sum -c --quiet "$NAME.dump.age.sha256" ) \
    || fallo "no se pudo calcular o comprobar el SHA-256" "No se publicó nada. Vuelve a intentarlo."
  informe_cabecera
  {
    echo "servidor_postgres=$P_MAJOR"
    echo "migraciones=$P_MIGS"
    echo "huella_esquema=$P_FP"
    echo "tablas=$R_TABLAS"
    echo "avisos=${#AVISOS[@]}"; for l in "${AVISOS[@]}"; do echo "  - $l"; done
    echo "--- integridad"; cat "$WORK/integridad.txt"
    echo "--- datos_restaurados (tabla|filas|huella md5)"; cat "$WORK/restaurado_datos.txt"
    echo "sha256=$(cut -d' ' -f1 "$pub/$NAME.dump.age.sha256")"
  } >> "$WORK/informe.txt" || fallo "no se pudo escribir el informe" "No se publicó nada. Vuelve a intentarlo."
  mv "$WORK/informe.txt" "$pub/$NAME.informe.txt"
  [[ -s "$pub/$NAME.dump.age" && -s "$pub/$NAME.dump.age.sha256" && -s "$pub/$NAME.informe.txt" ]] \
    || fallo "falta alguno de los tres archivos" "No se publicó nada. Vuelve a intentarlo."
  mv -T "$pub" "$dest" || fallo "no se pudo publicar la carpeta" "No se publicó nada. Vuelve a intentarlo."
  ARCHIVO=""; DUMP_OK=0; EXITO=1
  ok "$dest/"
  info "$NAME.dump.age  ·  $NAME.dump.age.sha256  ·  $NAME.informe.txt (sin secretos; puedes enviármelo)"
  titulo "SIGUIENTE: guarda DOS copias fuera de GitHub"
  info "bash respaldo-musica.sh copiar \"/mnt/c/Users/<TU_USUARIO>/OneDrive/Musica-respaldos\""
  info "bash respaldo-musica.sh copiar \"/mnt/e/Musica-respaldos\"      (disco USB; cambia la letra)"
  info "Comprobar una copia más adelante: bash respaldo-musica.sh verificar <carpeta>/$NAME/$NAME.dump.age"
  info "La clave privada NO va en esas carpetas: queda en tu gestor de contraseñas."
}

# ------------------------------------------------------------------ modo: copiar
copiar() {
  local dest="${1:-}"; PASO="copiar"
  [[ -n "$dest" ]] || fallo "falta la carpeta de destino" "Ejemplo: bash respaldo-musica.sh copiar \"/mnt/c/Users/<TU_USUARIO>/OneDrive/Musica-respaldos\""
  local dir; dir="$(ls -1d "$BASE_DIR"/musica-*/ 2>/dev/null | sort | tail -1 || true)"; dir="${dir%/}"
  [[ -n "$dir" ]] || fallo "no hay respaldos verificados en $BASE_DIR" "Primero ejecuta: bash respaldo-musica.sh"
  local n; n="$(basename "$dir")"
  [[ -s "$dir/$n.dump.age" && -s "$dir/$n.dump.age.sha256" && -s "$dir/$n.informe.txt" ]] || fallo "el respaldo $n está incompleto" "No lo copies; haz un respaldo nuevo."
  ( cd "$dir" && sha256sum -c --quiet "$n.dump.age.sha256" ) || fallo "el respaldo local no coincide con su sha256" "No lo copies; haz un respaldo nuevo."
  mkdir -p "$dest"
  en_repo_git "$dest" && fallo "el destino está dentro de un repositorio git" "Elige una carpeta que no sea un repositorio."
  [[ ! -e "$dest/$n" ]] || fallo "ya existe $dest/$n" "Esa copia ya está hecha. Si dudas de ella: bash respaldo-musica.sh verificar \"$dest/$n/$n.dump.age\""
  local tmp; tmp="$(mktemp -d "$dest/.$n.copiando.XXXXXX")" || fallo "no se pudo crear una carpeta temporal en $dest" "Revisa que el destino exista y tenga espacio."
  cp -r "$dir/." "$tmp/" || { rm -rf "${tmp:?}"; fallo "no se pudo copiar a $dest" "Se borró la copia incompleta. Revisa el espacio y repite."; }
  ( cd "$tmp" && sha256sum -c --quiet "$n.dump.age.sha256" ) || { rm -rf "${tmp:?}"; fallo "la copia en $dest no coincide con el original" "Se borró la copia incompleta. Repite."; }
  mv -T "$tmp" "$dest/$n" || { rm -rf "${tmp:?}"; fallo "no se pudo publicar la copia" "Repite."; }
  ok "copiado y comprobado: $dest/$n/"
  EXITO=1
}

# ------------------------------------------------------------------ modo: certificado
certificado() {
  local src="${1:-}"; PASO="certificado"
  titulo "Instalación del certificado raíz de Supabase (público; no es un secreto)"
  command -v openssl >/dev/null 2>&1 || fallo "falta openssl" "sudo apt update && sudo apt install -y openssl"
  [[ -f "$src" ]] || fallo "no existe «$src»" "Descárgalo en Supabase → proyecto «música» → Database Settings → SSL Configuration → Download certificate. En WSL estará en /mnt/c/Users/<TU_USUARIO>/Downloads/."
  ca_valida "$src" || fallo "«$src» no es un certificado raíz válido (debe ser un único certificado PEM, de autoridad, vigente y sin clave privada)" "Vuelve a descargarlo desde el panel de Supabase; no uses archivos recibidos por otros medios."
  mkdir -p "$KEY_DIR"; chmod 700 "$KEY_DIR"
  en_repo_git "$KEY_DIR" && fallo "la carpeta $KEY_DIR está dentro de un repositorio git" "Usa la carpeta por defecto."
  local tmp; tmp="$(mktemp "$KEY_DIR/.ca.XXXXXX")"
  openssl x509 -in "$src" -out "$tmp" && chmod 644 "$tmp" && mv -f "$tmp" "$CA_FILE" || { rm -f "$tmp"; fallo "no se pudo guardar el certificado" "Repite."; }
  ok "instalado en $CA_FILE (solo lectura dentro de los contenedores)"
  info "sujeto:  $(openssl x509 -in "$CA_FILE" -noout -subject | sed 's/^subject=//')"
  info "vence:   $(openssl x509 -in "$CA_FILE" -noout -enddate | cut -d= -f2)"
  info "SHA-256: $(ca_huella "$CA_FILE")"
  EXITO=1
}

# ------------------------------------------------------------------ modo: verificar
verificar() {
  local f="${1:-}"
  titulo "Verificación de una copia existente (no se conecta a producción)"
  paso 0 "Comprobando el archivo"
  [[ -f "$f" ]] || fallo "no existe el archivo «$f»" "Indica la ruta al .dump.age."
  if [[ -f "$f.sha256" ]]; then
    ( cd "$(dirname "$f")" && sha256sum -c --quiet "$(basename "$f").sha256" ) || fallo "el archivo no coincide con su sha256" "Esa copia está dañada; usa otra."
    ok "sha256 correcto"
  else
    aviso "no hay archivo .sha256 junto a la copia; se omite esa comprobación"
  fi
  preparar
  clave usar
  restaurar_y_verificar "$f"
  local inf="${f%.dump.age}.informe.txt"
  if [[ -f "$inf" ]]; then
    sed -n '/^--- datos_restaurados/,/^sha256=/p' "$inf" | sed '1d;$d' > "$WORK/esperado.txt"
    if cmp -s "$WORK/esperado.txt" "$WORK/restaurado_datos.txt"; then ok "datos idénticos a los del informe original ($R_TABLAS tablas)"
    else fallo "los datos restaurados no coinciden con el informe original" "Esa copia no es fiable; usa otra."; fi
  else
    aviso "sin informe original: no se compararon los datos tabla por tabla"
  fi
  EXITO=1
}

case "${1:-respaldo}" in
  respaldo)  respaldo ;;
  certificado) certificado "${2:-}" ;;
  copiar)    copiar "${2:-}" ;;
  verificar) verificar "${2:-}" ;;
  *) echo "Uso: bash respaldo-musica.sh [certificado <archivo.crt> | respaldo | copiar <carpeta> | verificar <archivo.dump.age>]"; exit 2 ;;
esac
