# Entrega de estabilización HTTP del importador

## Código modificado

- `src/lib/http/readJsonLimited.ts`: lector JSON con límite de bytes en streaming, cancelación cuando supera el máximo y errores específicos para contenido demasiado grande o JSON inválido.
- `src/app/api/import/route.ts`: aplica límite de 9,5 MB al cuerpo HTTP, límite de 3.000.000 caracteres a `text`, y valida `slug` antes de iniciar la importación.
- `tests/readJsonLimited.test.ts`: pruebas Vitest de JSON UTF-8, contenido sobredimensionado, `Content-Length`, JSON malformado y UTF-8 inválido.
- `scripts/check-import-route.mjs`: siete comprobaciones estáticas para asegurar que el endpoint sigue aplicando los límites.
- `.github/workflows/ci.yml`: pipeline con Node 22 y PostgreSQL 16, instalación limpia, `next typegen`, TypeScript, Vitest, checks de dominio y build.

## Verificaciones ejecutadas

- Lector acotado en runtime contra el archivo TypeScript real: 3/3 pruebas ejecutadas pasaron. El smoke previo también verificó el rechazo anticipado por `Content-Length`.
- Compilación estricta aislada de `readJsonLimited.ts`: pasó al aislar typeRoots porque `node_modules` está incompleto.
- Transpilación sintáctica de 149 archivos TS/TSX en `src`, `tests` y `scripts`: cero diagnósticos sintácticos.
- Checks estáticos acumulados: 29/29 (4 invariantes, 8 integridad, 7 administrativos, 3 layout y 7 importador).
- ZIP validado al generar.

## Bloqueo conocido

`npm ci` no puede completarse en este entorno por errores DNS `EAI_AGAIN` al descargar de `registry.npmjs.org`. Por esa razón no afirmo que Vitest, el typecheck completo, la compilación de Next.js o E2E estén superados. El workflow CI los ejecutará en un runner con acceso al registro.

## Alcance y seguridad

No se cambió el diseño visual, tipografía, base de datos, esquema de Supabase ni datos de producción. El endpoint del importador ahora rechaza cuerpos demasiado grandes antes de parsear el JSON, reduciendo el riesgo de consumo excesivo de memoria.
