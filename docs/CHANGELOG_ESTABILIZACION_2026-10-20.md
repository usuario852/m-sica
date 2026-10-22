# Estabilización — 20/10/2026

## Cambios

- El endpoint de importación limita el cuerpo HTTP en streaming (9,5 MB), además del máximo lógico de 3.000.000 caracteres del texto exportado.
- La lectura acotada rechaza `Content-Length` excesivo antes de leer, detiene streams que excedan el límite y rechaza JSON malformado o UTF-8 inválido.
- El endpoint valida `slug` y comprueba que `text` sea una cadena antes de invocar el dominio.
- Se añadieron pruebas Vitest para cuerpo válido Unicode, límite por streaming, `Content-Length` excesivo, JSON malformado y UTF-8 inválido.
- Se añadió un workflow de CI con Node 22, PostgreSQL 16, instalación limpia, generación de tipos de Next, typecheck, Vitest, verificadores de invariantes y build.

## Verificación realizada en este entorno

- `scripts/check-import-route.mjs`: 7 comprobaciones estáticas pasadas.
- `scripts/check-invariants.mjs`: 4 pasadas.
- `scripts/check-integrity.mjs`: 8 pasadas.
- `scripts/check-admin-integrity.mjs`: 7 pasadas.
- `scripts/check-export-layout.mjs`: 3 pasadas.
- Smoke de runtime del lector acotado ejecutado en esta sesión: JSON UTF-8 válido, tamaño excedido por streaming, JSON inválido y `Content-Length` excedido, los cuatro pasaron.

No se pudo completar `npm ci` por errores DNS `EAI_AGAIN` del registro npm. Las pruebas Vitest nuevas, typecheck completo, build y E2E permanecen pendientes hasta que CI pueda instalar dependencias.

## Impacto

No cambia el diseño visual, Schibsted Grotesk, navegación, esquema de base de datos ni datos de producción. El cambio solo limita y valida la petición HTTP del importador.


### E2E seguro: no cerrar procesos ajenos

- `scripts/run-e2e.sh` ya no intenta terminar procesos mediante `pgrep`.
- Detecta el puerto 3100 ocupado y falla sin borrar datos; gestiona el servidor lanzado por el script a través de su PID y un `trap` de limpieza.
- La comprobación estática se convierte en una prueba de regresión de ejecución para puerto ocupado.

## Exportación histórica CSV segura (2026-10-20)

- Las celdas de texto pasan por `csvCell`, que entrecomilla valores y neutraliza entradas que podrían ser interpretadas como fórmula por Excel/Sheets (`=`, `+`, `-`, `@`, incluso con espacios iniciales).
- La exportación CSV distingue `Original` y `Tardía (fuera del promedio original)`. Las medias y el total de votos siguen incluyendo solo `late=false`.
- Añadida regresión nativa `npm run test:csv-local` sin dependencias externas y test Vitest `tests/csv.test.ts`.
- CI y `check:static` ejecutan verificaciones de seguridad y estructura de la exportación.
