# Música — Seguridad de pruebas E2E (20-10-2026)

## Riesgo corregido

` scripts/run-e2e.sh` borraba `.data/pglite` y después ejecutaba el seed con la configuración de base de datos activa. Si `DATABASE_URL` apuntaba a PostgreSQL remoto, el recorrido podía insertar datos ficticios allí.

## Cambio

- Se exige `MUSICA_ALLOW_E2E_RESET=1` antes de cualquier operación destructiva.
- Se rechaza la ejecución cuando existe `DATABASE_URL`.
- El flujo usa `.data/e2e-pglite`, sin borrar `.data/pglite`.
- Se añadió `scripts/check-e2e-safety.mjs` a `npm run check:static`.
- El README documenta el comando de forma explícita.

## Verificación ejecutada

- `npm run check:static`: superado, incluido el nuevo guard.
- `npm run test:smoke`: superado, 17 assertions.
- `npm run test:import-local`: superado para el parser de WhatsApp/iPhone.
- `bash scripts/run-e2e.sh` sin opt-in: termina con exit 2 antes de borrar datos.
- `MUSICA_ALLOW_E2E_RESET=1 DATABASE_URL=postgres://example.invalid/prod bash scripts/run-e2e.sh`: termina con exit 2 y rechaza la base remota.

## Pendiente

No se pudo instalar dependencias completas; `npm ci`/acceso al registro falló por DNS. Por lo tanto, Vitest, typecheck global, `next build` y Playwright E2E aún requieren ejecutarse en un entorno con npm accesible. No se accedió ni modificó Supabase de producción.

## Revisión adicional del corredor E2E (20/10/2026)

Se encontró y corrigió otro riesgo: el script anterior usaba `pgrep`/`kill` para finalizar procesos `next-server` sin comprobar si pertenecían a esta ejecución. Ahora no mata procesos ajenos; falla si el puerto 3100 está ocupado, solo gestiona el PID que inicia y usa `trap` para limpiarlo. La comprobación `check-e2e-safety.mjs` verifica también el caso de puerto ocupado mediante una prueba local real.

Verificaciones reejecutadas tras el cambio:

- `check-invariants.mjs`: PASS.
- `check-integrity.mjs`: PASS (8 checks).
- `check-admin-integrity.mjs`: PASS (7 checks).
- `check-export-layout.mjs`: PASS (3 checks).
- `check-import-route.mjs`: PASS (7 checks).
- `check-api-hardening.mjs`: PASS (18 checks).
- `check-release-hygiene.mjs`: PASS (5 checks).
- `check-e2e-safety.mjs`: PASS (opt-in, rechazo de DATABASE_URL, carpeta local, puerto ocupado y ausencia de kill global).
- `tests/runtime-smoke.mjs`: PASS (17 assertions).
- `tests/import-realistic-local.mjs`: PASS.
- Transpilación sintáctica: 151 archivos TS/TSX, cero diagnósticos.

Pendiente: npm ci, Vitest, typecheck global, Next build, Playwright E2E completo y prueba en staging/dispositivos. No se usó ni modificó Supabase de producción.
