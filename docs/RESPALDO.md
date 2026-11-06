# Respaldo y restauración de Música

> Procedimiento vigente desde 2026-11-06. El primer respaldo real se hizo con la versión 1.2 de `scripts/respaldo/respaldo-musica.sh`.

## Qué se respalda
- **Sí:** el esquema `public` completo de Supabase: las 33 tablas con sus datos, índices, restricciones, RLS, secuencias e historial de migraciones. Es lo necesario para recuperar **los datos de la aplicación**.
- **No hace falta:** `auth` (la app usa su propia tabla de usuarios), Storage (no hay buckets) y las portadas (son URL externas).
- **No se puede con pg_dump; guárdalo en tu gestor de contraseñas:** la configuración del proyecto Supabase, la contraseña de la base, las variables de Vercel y los secretos de GitHub.

## Hacer un respaldo (Windows + WSL + Docker Desktop)
1. Una sola vez, el certificado raíz de Supabase: descárgalo en Supabase → proyecto «música» → Database Settings → SSL Configuration → Download certificate. Después ejecuta:
   `bash scripts/respaldo/respaldo-musica.sh certificado "/mnt/c/Users/<TU_USUARIO>/Downloads/prod-ca-2021.crt"`
2. `bash scripts/respaldo/respaldo-musica.sh`. La primera vez crea la clave `age` y se detiene para que la guardes en tu gestor. Después te pide el host del Session pooler y la contraseña de la base.
3. Guarda **dos copias fuera de GitHub**:
   `bash scripts/respaldo/respaldo-musica.sh copiar "/mnt/c/Users/<TU_USUARIO>/OneDrive/Musica-respaldos"`
   `bash scripts/respaldo/respaldo-musica.sh copiar "/mnt/e/Musica-respaldos"`

Sobre producción el script **solo lee**:
- se conecta con SSL `verify-full`;
- vuelca la base cifrándola con `age` al momento, sin dejar datos sin cifrar en disco;
- restaura la copia en un PostgreSQL local **sin red**;
- compara esquema, datos e integridad con producción.

Solo publica la carpeta `musica-<fecha>/` (`.dump.age`, `.sha256`, `.informe.txt`) si **todo** coincide.

## Comprobar una copia (mensual)
`bash scripts/respaldo/respaldo-musica.sh verificar <carpeta>/musica-<fecha>/musica-<fecha>.dump.age`

## Restaurar en Supabase
Solo con aprobación expresa y en un proyecto **nuevo y vacío**: `scripts/respaldo/restaurar-en-supabase.sql`.
- La parte A se ejecuta antes de restaurar: quita los permisos por defecto de la API pública y comprueba permisos efectivos.
- La parte B se ejecuta después: vuelve a bloquear la API.
- La parte C comprueba el resultado.

Después hay que cambiar `DATABASE_URL` de Producción en Vercel y volver a desplegar.

## Pruebas del procedimiento
`scripts/respaldo/pruebas/` contiene el entorno y las 47 comprobaciones automáticas, con su resultado del 2026-11-06. El `LEEME.txt` separa lo probado con Docker y PostgreSQL reales de lo simulado.

Pendiente de probar en Supabase real: una restauración completa en un proyecto Supabase.

## Nota sobre migraciones nuevas
La huella de esquema esperada del script corresponde a las migraciones 001–017. Tras aplicar 018 o posteriores, el respaldo mostrará un **AVISO** informativo («la huella del esquema cambió»). La verificación que decide es la comparación de producción con la copia restaurada, hecha en el momento.
