#!/usr/bin/env bash
# Pruebas reproducibles de respaldo-musica.sh v1.2 (en el entorno de Claude, NO en el ordenador del propietario).
#
# Dos bloques:
#  SIM  · docker SIMULADO (pruebas/docker-simulado/docker): ejecuta los binarios locales de PostgreSQL 16.
#         «Producción» = base local $PROD_SIM por TCP sin SSL. Sirve para probar la lógica y los fallos inyectados.
#  REAL · docker REAL (Docker Engine 29) con imagen de prueba construida con binarios PostgreSQL 16, etiquetada
#         postgres:17 solo en este entorno (Docker Hub está bloqueado aquí). «Producción» = clúster PostgreSQL 16
#         separado en 172.17.0.1:5432 con SSL y contraseña (scram); el script lo verifica con verify-full contra una
#         CA DE PRUEBA (no la de Supabase). El envoltorio pruebas/docker-real/docker
#         solo cambia el nombre del motor («Docker Desktop») y resuelve el host del pooler a 172.17.0.1.
#
# Requisitos (ver el informe de pruebas): servidor PostgreSQL local en 127.0.0.1:5432 (usuario ci, trust) con la base
# $PROD_SIM sembrada con datos FICTICIOS (scripts/seed.ts del repo); clúster «prod» de prueba en 172.17.0.1; age; dockerd.
# Uso: bash ejecutar-pruebas.sh <ruta a respaldo-musica.sh> [sim|real|todo]
set -uo pipefail
SCRIPT="$(realpath "$1")"; QUE="${2:-todo}"
AQUI="$(cd "$(dirname "$0")" && pwd)"
PASS='ClaveDePrueba-NoReal-123'; HOSTP='aws-0-sa-east-1.pooler.supabase.com'; CERTS=/tmp/musica-certs-prueba
FALLAN=0; TOTAL=0
comprobar() { TOTAL=$((TOTAL+1)); if eval "$2"; then echo "   PASA  $1"; else echo "   FALLA $1   [condición: $2]"; FALLAN=$((FALLAN+1)); fi; }
ejecutar() { # $1=etiqueta $2=entrada; resto: argumentos del script. Deja la salida en $OUT y el código en $RC.
  local et="$1" in="$2"; shift 2
  OUT="$(printf "$in" | bash "$SCRIPT" "$@" 2>&1)"; RC=$?
  echo "-- $et  (código $RC)"; grep -E '✖ FALLO|Qué hacer|NO-VERIFICADO|✔ TERMINADO' <<<"$OUT" | sed 's#'"$HOME"'#~#g; s/^/      /' | head -4
}
publicados() { ls -1d "$HOME"/musica-respaldos/musica-*/ 2>/dev/null | wc -l; }
fallidos()   { ls -1 "$HOME"/musica-respaldos/fallidos/*.dump.age 2>/dev/null | wc -l; }
completo()   { local d; d="$(ls -1d "$1"/musica-*/ 2>/dev/null | sort | tail -1)"; d="${d%/}"; local n; n="$(basename "$d")"
               [[ -s "$d/$n.dump.age" && -s "$d/$n.dump.age.sha256" && -s "$d/$n.informe.txt" ]] && (cd "$d" && sha256sum -c --quiet "$n.dump.age.sha256"); }
ultimo()     { local d; d="$(ls -1d "$1"/musica-*/ 2>/dev/null | sort | tail -1)"; d="${d%/}"; echo "$d/$(basename "$d").dump.age"; }
secretos()   { local k; k="$(grep -h AGE-SECRET "$HOME/.config/musica-respaldo/clave-privada-age.txt")"
               ! grep -rqF -- "$PASS" "$HOME" "$@" 2>/dev/null && [[ -z "$(grep -rlF -- "$k" "$HOME" "$@" 2>/dev/null | grep -v clave-privada-age.txt)" ]]; }

bloque_sim() {
  echo; echo "=================== SIM · docker simulado, PostgreSQL 16 local ==================="
  export HOME; HOME="$(mktemp -d)"; local DEST; DEST="$(mktemp -d)"
  export SHIM_STATE; SHIM_STATE="$(mktemp -d)"; export SHIM_PROD_DB="${PROD_SIM:-fakeprod}"
  local OLDPATH="$PATH"; export PATH="$AQUI/docker-simulado:$PATH"
  ejecutar "S1 primera ejecución: crea la clave y se detiene" ''
  comprobar "clave creada con permisos 600" '[[ "$(stat -c %a "$HOME/.config/musica-respaldo/clave-privada-age.txt")" == 600 ]]'
  comprobar "no se publicó nada" '[[ $(publicados) == 0 && $RC == 0 ]]'
  ejecutar "C0 respaldo sin certificado raíz instalado" "SI\n"
  comprobar "se detiene en el paso 3 antes de pedir host y contraseña" '[[ $RC == 1 ]] && grep -q "FALLO en el paso 3: falta o no es válido el certificado" <<<"$OUT"'
  ejecutar "C1 certificado de servidor (sin CA:TRUE)" '' certificado "$CERTS/srv-correcto.crt"
  comprobar "rechazado" '[[ $RC == 1 && ! -e "$HOME/.config/musica-respaldo/supabase-ca.crt" ]]'
  ejecutar "C2 CA caducada" '' certificado "$CERTS/ca-caducada.crt"
  comprobar "rechazada" '[[ $RC == 1 && ! -e "$HOME/.config/musica-respaldo/supabase-ca.crt" ]]'
  ejecutar "C3 archivo con clave privada" '' certificado "$CERTS/ca-con-clave.pem"
  comprobar "rechazado" '[[ $RC == 1 && ! -e "$HOME/.config/musica-respaldo/supabase-ca.crt" ]]'
  ejecutar "C4 archivo con dos certificados" '' certificado "$CERTS/dos-ca.pem"
  comprobar "rechazado" '[[ $RC == 1 && ! -e "$HOME/.config/musica-respaldo/supabase-ca.crt" ]]'
  ejecutar "C5 archivo inexistente" '' certificado "$CERTS/no-existe.crt"
  comprobar "rechazado" '[[ $RC == 1 ]]'
  ejecutar "C6 CA válida" '' certificado "$CERTS/ca.crt"
  comprobar "instalada con permisos 644 e idéntica al original" '[[ $RC == 0 && "$(stat -c %a "$HOME/.config/musica-respaldo/supabase-ca.crt")" == 644 ]] && cmp -s <(openssl x509 -in "$CERTS/ca.crt") "$HOME/.config/musica-respaldo/supabase-ca.crt"'
  ejecutar "S2 respaldo completo" "$HOSTP\n$PASS\n"
  comprobar "código 0 y una carpeta publicada con los 3 archivos y SHA-256 correcto" '[[ $RC == 0 && $(publicados) == 1 ]] && completo "$HOME/musica-respaldos"'
  comprobar "sin carpetas .en-curso ni fallidos" '[[ -z "$(ls -A "$HOME/musica-respaldos" | grep en-curso)" && $(fallidos) == 0 ]]'
  ejecutar "S3 copiar a un destino" '' copiar "$DEST"
  comprobar "copia publicada completa y sin temporales" '[[ $RC == 0 ]] && completo "$DEST" && [[ -z "$(ls -A "$DEST" | grep copiando)" ]]'
  local DEST2 N; DEST2="$(mktemp -d)"; N="$(basename "$(dirname "$(ultimo "$DEST")")")"
  mkdir "$DEST2/.$N.copiando"; echo "no borrar" > "$DEST2/.$N.copiando/ajeno.txt"
  ejecutar "S3a copiar con una carpeta «.copiando» ajena en el destino" '' copiar "$DEST2"
  comprobar "copia completa y la carpeta ajena intacta (temporal único, sin borrado preventivo)" '[[ $RC == 0 ]] && completo "$DEST2" && [[ "$(cat "$DEST2/.$N.copiando/ajeno.txt")" == "no borrar" && $(ls -A "$DEST2" | grep -c copiando) == 1 ]]'
  ejecutar "S3b copiar otra vez al mismo destino" '' copiar "$DEST"
  comprobar "se niega a sobrescribir" '[[ $RC == 1 ]]'
  ejecutar "S4 verificar la copia" '' verificar "$(ultimo "$DEST")"
  comprobar "verificada" '[[ $RC == 0 ]] && grep -q "datos idénticos" <<<"$OUT"'
  local DAN; DAN="$(mktemp -d)/musica-x"; mkdir -p "$DAN"; cp "$(ultimo "$DEST")" "$(ultimo "$DEST").sha256" "$DAN/"
  local F; F="$DAN/$(basename "$(ultimo "$DEST")")"; printf 'x' | dd of="$F" bs=1 seek=5000 conv=notrunc 2>/dev/null
  ejecutar "S5 verificar copia dañada (con su SHA-256)" '' verificar "$F"
  comprobar "rechazada por SHA-256" '[[ $RC == 1 ]] && grep -q sha256 <<<"$OUT"'
  rm -f "$F.sha256"; ejecutar "S5b verificar copia dañada (sin SHA-256)" '' verificar "$F"
  comprobar "rechazada al descifrar" '[[ $RC == 1 ]] && grep -q "descifrar" <<<"$OUT"'
  local K="$HOME/.config/musica-respaldo/clave-privada-age.txt"; mv "$K" "$K.bak"; age-keygen -o "$K" 2>/dev/null
  ejecutar "S6 verificar con otra clave" '' verificar "$(ultimo "$DEST")"; mv -f "$K.bak" "$K"
  comprobar "rechazada" '[[ $RC == 1 ]]'
  ejecutar "S7 host de conexión directa (IPv6)" "db.himwiqnrrsacxcyqikfa.supabase.co\nx\n"
  comprobar "rechazado antes de conectar" '[[ $RC == 1 ]] && grep -q "Session pooler" <<<"$OUT"'
  SHIM_FAIL_DUMP=1 ejecutar "S8 pg_dump se corta a mitad" "$HOSTP\n$PASS\n"
  comprobar "nada publicado y nada en fallidos" '[[ $RC == 1 && $(publicados) == 1 && $(fallidos) == 0 ]]'
  SHIM_TAMPER=1 ejecutar "S9 la copia restaurada no coincide con producción" "$HOSTP\n$PASS\n"
  comprobar "nada publicado; archivo apartado como NO-VERIFICADO" '[[ $RC == 1 && $(publicados) == 1 && $(fallidos) == 1 ]]'
  PATH="$AQUI/sha-falla:$PATH" ejecutar "S10 falla el SHA-256 al publicar (publicación atómica)" "$HOSTP\n$PASS\n"
  comprobar "nada publicado; archivo apartado como NO-VERIFICADO" '[[ $RC == 1 && $(publicados) == 1 && $(fallidos) == 2 ]]'
  SHIM_EP='tcp://192.0.2.10:2376' SHIM_CTX=remoto ejecutar "S11a contexto Docker remoto" ''
  comprobar "rechazado en el paso 1" '[[ $RC == 1 ]] && grep -q "motor remoto" <<<"$OUT"'
  DOCKER_HOST='tcp://192.0.2.10:2375' ejecutar "S11b DOCKER_HOST remoto" ''
  comprobar "rechazado en el paso 1" '[[ $RC == 1 ]] && grep -q "DOCKER_HOST" <<<"$OUT"'
  SHIM_OS='Ubuntu 24.04' ejecutar "S11c motor que no es Docker Desktop" ''
  comprobar "rechazado en el paso 1" '[[ $RC == 1 ]] && grep -q "no es Docker Desktop" <<<"$OUT"'
  comprobar "S12 sin restos: .en-curso, contenedores simulados, bases temporales" '[[ -z "$(ls -A "$HOME/musica-respaldos" | grep en-curso)" && -z "$(ls -A "$SHIM_STATE")" && "$(psql postgres://ci@127.0.0.1:5432/postgres -tAc "select count(*) from pg_database where datname like '"'"'shim_%'"'"'")" == 0 ]]'
  comprobar "S13 contraseña y clave privada no aparecen en ningún archivo generado" 'secretos "$DEST"'
  export PATH="$OLDPATH"
}

bloque_real() {
  echo; echo "=================== REAL · docker real, imagen de prueba PG16, «prod» con SSL ==================="
  export HOME; HOME="$(mktemp -d)"; local DEST; DEST="$(mktemp -d)"
  local OLDPATH="$PATH"; export PATH="$AQUI/docker-real:$PATH"
  mkdir -p "$HOME/.config/musica-respaldo"; chmod 700 "$HOME/.config/musica-respaldo"
  age-keygen -o "$HOME/.config/musica-respaldo/clave-privada-age.txt" 2>/dev/null; : > "$HOME/.config/musica-respaldo/.clave-guardada-en-gestor"
  ejecutar "R0 instalar la CA de prueba" '' certificado "$CERTS/ca.crt"
  comprobar "instalada" '[[ $RC == 0 ]]'
  ejecutar "R1 respaldo completo con contenedores reales" "$HOSTP\n$PASS\n"
  comprobar "código 0, carpeta publicada completa" '[[ $RC == 0 ]] && completo "$HOME/musica-respaldos"'
  comprobar "la conexión a «prod» usó SSL y contraseña (scram)" 'grep -q "conectado como postgres.himwiqnrrsacxcyqikfa" <<<"$OUT"'
  comprobar "base local real: sin red y sin puertos" 'grep -q "aislada: sin red, sin puertos" <<<"$OUT"'
  comprobar "33 tablas idénticas a «prod»" 'grep -q "33 de 33 tablas" <<<"$OUT"'
  comprobar "el informe registra verify-full y la huella del certificado" 'grep -q "^ssl=verify-full · certificado raíz sha256=" "$(dirname "$(ultimo "$HOME/musica-respaldos")")"/*.informe.txt'
  local CAF="$HOME/.config/musica-respaldo/supabase-ca.crt" RO
  # Como root dentro del contenedor (la imagen oficial ejecuta como root): solo el montaje de solo lectura puede impedir la escritura.
  RO="$(/usr/bin/docker run --rm --user 0 --mount "type=bind,src=$CAF,dst=/run/musica/supabase-ca.crt,readonly" postgres:17 sh -c 'echo x >> /run/musica/supabase-ca.crt' 2>&1)"
  comprobar "R1m el certificado montado es de solo lectura incluso para root dentro del contenedor" '[[ "$RO" == *"Read-only file system"* ]] && cmp -s <(openssl x509 -in "$CERTS/ca.crt") "$CAF"'
  bash "$SCRIPT" certificado "$CERTS/otra-ca.crt" >/dev/null 2>&1
  ejecutar "R1v certificado raíz ajeno (posible suplantación)" "$HOSTP\n$PASS\n"
  comprobar "rechazado por identidad en el paso 3, nada publicado" '[[ $RC == 1 && $(publicados) == 1 ]] && grep -q "no demostró su identidad" <<<"$OUT" && grep -qi "certificate verify failed" <<<"$OUT"'
  local CONTRASTE; CONTRASTE="$(/usr/bin/docker run --rm --add-host "$HOSTP:172.17.0.1" -e PGPASSWORD="$PASS" -e PGSSLMODE=require postgres:17 psql -h "$HOSTP" -U postgres.himwiqnrrsacxcyqikfa -d postgres -XtAc 'select 1' 2>&1)"
  comprobar "R1v′ contraste: con «require» (v1.1) esa misma conexión NO se habría rechazado" '[[ "$CONTRASTE" == 1 ]]'
  bash "$SCRIPT" certificado "$CERTS/ca.crt" >/dev/null 2>&1
  cambiar_cert() { cp "$CERTS/$1.crt" /tmp/pgprod/server.crt; cp "$CERTS/$1.key" /tmp/pgprod/server.key; chown postgres /tmp/pgprod/server.*; chmod 600 /tmp/pgprod/server.key
                   su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D /tmp/pgprod reload" >/dev/null; sleep 1; }
  cambiar_cert srv-malnombre
  ejecutar "R1n servidor con certificado válido de la CA pero para otro nombre (otro.example.com)" "$HOSTP\n$PASS\n"
  cambiar_cert srv-correcto
  comprobar "rechazado por identidad en el paso 3, nada publicado" '[[ $RC == 1 && $(publicados) == 1 ]] && grep -q "no demostró su identidad" <<<"$OUT" && grep -qi "does not match host name" <<<"$OUT"'
  ejecutar "R1b contraseña incorrecta" "$HOSTP\nincorrecta\n"
  comprobar "rechazada sin publicar nada" '[[ $RC == 1 && $(publicados) == 1 ]] && grep -q "password authentication failed" <<<"$OUT"'
  ejecutar "R2 copiar" '' copiar "$DEST"
  comprobar "copia completa" '[[ $RC == 0 ]] && completo "$DEST"'
  ejecutar "R3 verificar la copia con contenedores reales" '' verificar "$(ultimo "$DEST")"
  comprobar "verificada" '[[ $RC == 0 ]] && grep -q "datos idénticos" <<<"$OUT"'
  local F; F="$(ultimo "$DEST")"; printf 'x' | dd of="$F" bs=1 seek=4000 conv=notrunc 2>/dev/null
  ejecutar "R4 copia dañada" '' verificar "$F"
  comprobar "rechazada" '[[ $RC == 1 ]]'
  comprobar "R5 no quedan contenedores de restauración" '[[ -z "$(/usr/bin/docker ps -aq --filter name=musica-restore)" ]]'
  export PATH="$OLDPATH"
  echo "-- R6 comprobación del motor con el docker REAL, sin envoltorio"
  local F2; F2="$(ultimo "$HOME/musica-respaldos")"
  ejecutar "R6a motor real (Docker Engine en Ubuntu, no Docker Desktop)" '' verificar "$F2"
  comprobar "rechazado" '[[ $RC == 1 ]] && grep -q "no es Docker Desktop" <<<"$OUT"'
  DOCKER_HOST='tcp://192.0.2.10:2375' ejecutar "R6b DOCKER_HOST remoto" '' verificar "$F2"
  comprobar "rechazado" '[[ $RC == 1 ]] && grep -q "DOCKER_HOST" <<<"$OUT"'
  /usr/bin/docker context create musica-remoto-prueba --docker host=tcp://192.0.2.10:2376 >/dev/null 2>&1
  DOCKER_CONTEXT=musica-remoto-prueba ejecutar "R6c contexto remoto" '' verificar "$F2"
  /usr/bin/docker context rm -f musica-remoto-prueba >/dev/null 2>&1
  comprobar "rechazado" '[[ $RC == 1 ]] && grep -q "motor remoto" <<<"$OUT"'
  echo "-- R7 exposición documentada de PGPASSWORD dentro de un contenedor mientras existe"
  local cid; cid="$(PGPASSWORD="$PASS" /usr/bin/docker run -d -e PGPASSWORD postgres:17 sleep 3)"
  local vista; vista="$(/usr/bin/docker inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$cid" | grep -c '^PGPASSWORD=.\+')"
  /usr/bin/docker rm -f "$cid" >/dev/null
  comprobar "visible con docker inspect mientras el contenedor existe (por eso se exige motor local y --rm)" '[[ "$vista" == 1 ]]'
  comprobar "R8 contraseña y clave privada no aparecen en ningún archivo generado" 'secretos "$DEST"'
}

[[ "$QUE" == sim || "$QUE" == todo ]] && bloque_sim
[[ "$QUE" == real || "$QUE" == todo ]] && bloque_real
echo; echo "RESULTADO: $((TOTAL-FALLAN)) de $TOTAL comprobaciones pasan."
[[ $FALLAN == 0 ]]
