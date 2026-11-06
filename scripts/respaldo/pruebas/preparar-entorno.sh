#!/usr/bin/env bash
# Prepara el entorno de pruebas usado el 2026-11-06 (Ubuntu 24.04, PostgreSQL 16 del sistema, Docker Engine, sin acceso a Docker Hub).
# 1) base «producción simulada» para el bloque SIM: fakeprod en el servidor local 127.0.0.1:5432 (usuario ci), sembrada con datos FICTICIOS;
# 2) imagen de prueba «postgres:17» construida con los binarios PostgreSQL 16 locales (SOLO para este entorno);
# 3) certificados de prueba y 4) clúster «prod» en 172.17.0.1:5432 con SSL (verify-full) y contraseña scram, con los mismos datos ficticios.
# Uso: REPO=/ruta/al/repo/m-sica bash preparar-entorno.sh
set -euo pipefail
REPO="${REPO:?ruta al repositorio}"; U=postgres://ci@127.0.0.1:5432; PASS='ClaveDePrueba-NoReal-123'
W="$(mktemp -d)"; trap 'rm -rf "${W:?}"' EXIT

# 1) base SIM con el esquema 001–017 y datos ficticios
psql $U/postgres -qX -c "DROP DATABASE IF EXISTS fakeprod" -c "CREATE DATABASE fakeprod"
( cd "$REPO" && DATABASE_URL=$U/fakeprod npx tsx scripts/seed.ts >/dev/null )

# 2) imagen de prueba
R="$W/root"; mkdir -p "$R"
files=$( (for b in postgres initdb pg_ctl psql pg_dump pg_restore pg_isready; do echo /usr/lib/postgresql/16/bin/$b; ldd /usr/lib/postgresql/16/bin/$b | grep -oE '/[^ ]+'; done
          for b in /bin/sh /usr/bin/sleep /usr/bin/cat; do echo $b; ldd $b | grep -oE '/[^ ]+'; done) | sort -u)
for f in $files; do mkdir -p "$R$(dirname $f)"; cp -L $f "$R$f"; done
mkdir -p "$R/usr/lib/postgresql/16/lib" "$R/usr/share/postgresql/16"
cp -a /usr/lib/postgresql/16/lib/. "$R/usr/lib/postgresql/16/lib/"; cp -a /usr/share/postgresql/16/. "$R/usr/share/postgresql/16/"
for so in "$R"/usr/lib/postgresql/16/lib/*.so; do ldd "$so" 2>/dev/null | grep -oE '/[^ ]+' || true; done | sort -u | while read -r f; do [ -e "$R$f" ] || { mkdir -p "$R$(dirname "$f")"; cp -L "$f" "$R$f"; }; done
mkdir -p "$R/usr/share/zoneinfo" "$R/etc" "$R/tmp" "$R/var/run/postgresql" "$R/var/lib/postgresql/data"; cp -a /usr/share/zoneinfo/UTC /usr/share/zoneinfo/Etc "$R/usr/share/zoneinfo/"; chmod 1777 "$R/tmp"
printf 'root:x:0:0:root:/root:/bin/sh\npostgres:x:999:999:postgres:/var/lib/postgresql:/bin/sh\n' > "$R/etc/passwd"; printf 'root:x:0:\npostgres:x:999:\n' > "$R/etc/group"
cat > "$R/docker-entrypoint.sh" <<'EP'
#!/bin/sh
# Imita lo esencial de la imagen oficial: inicializa, anuncia «init process complete» y arranca solo por socket.
set -e
PGDATA=/var/lib/postgresql/data
if [ ! -s "$PGDATA/PG_VERSION" ]; then initdb -D "$PGDATA" -U postgres --auth=trust --encoding=UTF8 --locale=C >/dev/null; echo "PostgreSQL init process complete; ready for start up."; fi
exec postgres -D "$PGDATA" -c listen_addresses='' -c unix_socket_directories=/var/run/postgresql
EP
chmod 755 "$R/docker-entrypoint.sh"; chown -R 999:999 "$R/var/run/postgresql" "$R/var/lib/postgresql"
tar -C "$R" -c . | docker import --change 'ENV PATH=/usr/lib/postgresql/16/bin:/usr/bin:/bin' --change 'USER 999' --change 'CMD ["/docker-entrypoint.sh"]' - musica-prueba/pg16-local:1 >/dev/null
docker tag musica-prueba/pg16-local:1 postgres:17

# 3) certificados de PRUEBA (solo este entorno): CA de prueba, otra CA, certificado de servidor para el host del pooler,
#    certificado con nombre incorrecto, certificado sin CA:TRUE y CA caducada. Los pide ejecutar-pruebas.sh.
C=/tmp/musica-certs-prueba; rm -rf "${C:?}"; mkdir -p $C
HOSTP=aws-0-sa-east-1.pooler.supabase.com
openssl req -x509 -newkey rsa:2048 -nodes -days 3 -subj "/CN=CA de prueba Musica" -keyout $C/ca.key -out $C/ca.crt \
  -addext basicConstraints=critical,CA:TRUE -addext keyUsage=critical,keyCertSign,cRLSign 2>/dev/null
openssl req -x509 -newkey rsa:2048 -nodes -days 3 -subj "/CN=Otra CA ajena" -keyout $C/otra-ca.key -out $C/otra-ca.crt \
  -addext basicConstraints=critical,CA:TRUE -addext keyUsage=critical,keyCertSign,cRLSign 2>/dev/null
servidor() { # $1 nombre de archivo  $2 nombre DNS
  openssl req -newkey rsa:2048 -nodes -subj "/CN=$2" -keyout $C/$1.key -out $C/$1.csr 2>/dev/null
  openssl x509 -req -in $C/$1.csr -CA $C/ca.crt -CAkey $C/ca.key -CAcreateserial -days 2 -out $C/$1.crt \
    -extfile <(printf 'subjectAltName=DNS:%s\nbasicConstraints=CA:FALSE\n' "$2") 2>/dev/null; }
servidor srv-correcto "$HOSTP"; servidor srv-malnombre otro.example.com
python3 - "$C" <<'PY'
import sys, datetime
from cryptography import x509; from cryptography.x509.oid import NameOID
from cryptography.hazmat.primitives import hashes, serialization; from cryptography.hazmat.primitives.asymmetric import rsa
k=rsa.generate_private_key(public_exponent=65537,key_size=2048); n=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,"CA caducada")])
now=datetime.datetime.now(datetime.timezone.utc)
c=(x509.CertificateBuilder().subject_name(n).issuer_name(n).public_key(k.public_key()).serial_number(1)
   .not_valid_before(now-datetime.timedelta(days=10)).not_valid_after(now-datetime.timedelta(days=1))
   .add_extension(x509.BasicConstraints(ca=True,path_length=None),critical=True).sign(k,hashes.SHA256()))
open(sys.argv[1]+"/ca-caducada.crt","wb").write(c.public_bytes(serialization.Encoding.PEM))
PY
cat $C/ca.crt $C/ca.key > $C/ca-con-clave.pem; cat $C/ca.crt $C/otra-ca.crt > $C/dos-ca.pem; chmod 644 $C/*.crt $C/*.pem

# 4) clúster «prod» de prueba con SSL (certificado firmado por la CA de prueba para el host del pooler) y contraseña scram
D=/tmp/pgprod; su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D $D stop" >/dev/null 2>&1 || true; rm -rf "${D:?}"; mkdir -p $D /tmp/pgprod-sock; chown postgres $D /tmp/pgprod-sock
su postgres -c "/usr/lib/postgresql/16/bin/initdb -D $D -U admin --auth=trust --encoding=UTF8 --locale=C.UTF-8" >/dev/null
cp $C/srv-correcto.crt $D/server.crt; cp $C/srv-correcto.key $D/server.key; chown postgres $D/server.*; chmod 600 $D/server.key
printf "listen_addresses = '172.17.0.1'\nport = 5432\nssl = on\nunix_socket_directories = '/tmp/pgprod-sock'\n" >> $D/postgresql.conf
printf 'local all all trust\nhostssl all all 172.17.0.0/16 scram-sha-256\nhost all all 172.17.0.0/16 reject\n' > $D/pg_hba.conf
su postgres -c "/usr/lib/postgresql/16/bin/pg_ctl -D $D -l /tmp/pgprod.log -w start" >/dev/null
psql -h /tmp/pgprod-sock -U admin -d postgres -qX -c "CREATE ROLE \"postgres.himwiqnrrsacxcyqikfa\" LOGIN SUPERUSER PASSWORD '$PASS'"
pg_dump -d $U/fakeprod --schema=public -Fc --no-owner --no-privileges -f "$W/fp.dump"
pg_restore --list "$W/fp.dump" | grep -vE '^[0-9]+; [0-9]+ [0-9]+ (SCHEMA|COMMENT) - (SCHEMA )?public ' > "$W/fp.lista"
pg_restore -h /tmp/pgprod-sock -U admin -d postgres -L "$W/fp.lista" --exit-on-error --single-transaction --no-owner --no-privileges "$W/fp.dump"
echo "entorno listo: fakeprod, imagen $(docker images -q postgres:17), «prod» en 172.17.0.1 con $(psql -h /tmp/pgprod-sock -U admin -d postgres -tAc 'select count(*) from reviews') reseñas ficticias"
