# Entrega: exportación CSV segura y separación de reseñas tardías

Fecha: 2026-10-20

## Cambios

- Nueva utilidad pura `src/lib/csv.ts`: entrecomilla todas las celdas de texto, escapa comillas y antepone apóstrofo cuando el valor empieza (también tras espacios o BOM) con `=`, `+`, `-` o `@`, para evitar que Excel/Sheets lo interpreten como fórmula.
- `exportGroupCsv` incorpora una columna `Tipo de reseña` con `Original` o `Tardía (fuera del promedio original)`. Las consultas de media y votos continúan excluyendo `late=true`.
- Se añadieron `tests/csv.test.ts` (Vitest) y `tests/csv-export-local.mjs` (Node nativo sin dependencias externas).
- `npm run test:csv-local`, `npm run check:static` y CI ejecutan las nuevas regresiones.

## Verificaciones ejecutadas en este entorno

- `node --experimental-strip-types tests/csv-export-local.mjs`: PASS, 7/7 aserciones.
- `npm run check:static`: PASS (todos los verificadores incluidos en el script).
- `npm run test:smoke`: PASS, 17 aserciones.
- `npm run test:import-local`: PASS.
- `tsc --noEmit --strict --target ES2022 --module ESNext --moduleResolution bundler --lib ES2022,DOM src/lib/csv.ts`: PASS.
- Transpilación sintáctica TypeScript/TSX sobre `src`, `tests` y `scripts`: PASS, 153 archivos, cero diagnósticos.

## Pendiente

La prueba `tests/csv.test.ts` aún no se ejecutó bajo Vitest, y tampoco se pudo ejecutar el build completo. `npm ci` sigue fallando al descargar dependencias por `EAI_AGAIN` desde `registry.npmjs.org`. No hay pruebas contra Supabase real ni en dispositivos Android/iPhone.

No se modificaron datos ni credenciales de producción. No se cambió `globals.css`, la tipografía ni la navegación visual.
