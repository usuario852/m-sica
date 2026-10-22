# Estado de continuación — 20 de octubre de 2026

## Trabajo de esta pasada

1. Añadido `npm run test:import-local`: regresión nativa del parser de WhatsApp con fixture sintético.
2. Añadido `npm run test:smoke`: pruebas nativas sin dependencias para lector HTTP limitado y validación de endpoints Web Push.
3. GitHub Actions ejecuta ambas pruebas junto a CI, y `check:static` ahora incluye el control de higiene de liberación.
4. El check de higiene rechaza otra app anidada, `node_modules`, archivos `.env` reales y archivos esenciales ausentes.

## Verificación ejecutada

- `node --experimental-strip-types tests/runtime-smoke.mjs`: PASS, 11 assertions.
- `node --experimental-strip-types tests/import-realistic-local.mjs`: PASS.
- `npm run check:static`: PASS (los subchecks reportan 4 invariantes, 8 de integridad, 7 administrativos, 3 de exportación, 7 de importación, 12 de APIs y 5 de higiene).
- Transpilación sintáctica con TypeScript global: 151 archivos TS/TSX, 0 diagnósticos.
- `npm ci` / Vitest / `tsc --noEmit` / `next build`: NO verificados. El registro npm devolvió `EAI_AGAIN` en intentos previos.
- Sin conexión al proyecto real de Supabase; no se alteró producción. Sin pruebas físicas Android/iPhone.

## Riesgo residual

Las comprobaciones estáticas muestran patrones en el código, no garantizan transacciones y permisos bajo carga. La liberación sigue bloqueada hasta ejecutar CI completo, E2E contra staging, backup/restore y pruebas móviles.
