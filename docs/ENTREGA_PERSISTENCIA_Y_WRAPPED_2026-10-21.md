# Persistencia de evidencias y Wrapped corregido — 21 octubre 2026

## Implementado
- Migración 012: `import_evidence_history` guarda evidencia original y las notas anterior/corregida de forma duradera, con autor de la corrección.
- Al corregir una nota de una reseña importada, `linkUnresolvedRating` escribe la revisión y la evidencia en la misma transacción que actualiza `reviews.rating`.
- Invalida cachés `sum`, `wa` y `wrapped` para el ciclo corregido. La función `loadWrapped` calcula el resultado desde `reviews.rating` en cada carga, por lo que refleja los valores actuales. La información histórica de la corrección queda en auditoría.
- Las reseñas originales no se reescriben en esta operación.

## Límites
- El historial de evidencia requiere aplicar la migración 012 en staging antes de usar la corrección: sin migración, la transacción fallará sin modificar la nota.
- No se ha verificado la transacción contra PostgreSQL/Supabase real.
- La invalidación cubre claves conocidas por ciclo; deben auditarse otras cachés y exportaciones que puedan persistir valores antiguos.
- No se regeneran capturas PNG guardadas por usuarios; al volver a abrir el Wrapped se calcularán datos vigentes.
- Las pruebas nuevas son de integración estática, no sustituyen pruebas de base de datos.

## Verificaciones ejecutadas
- `node tests/evidence-persistence-local.mjs`: 10/10.
- `node --experimental-strip-types tests/evidence-link-local.mjs`: 6/6.
- `npm run check:static`: aprobado.
- `npm run test:semantic-local`: aprobado.
- `npm run test:unresolved-local`: 7/7.

No se modificó Supabase de producción, CSS global, tipografía ni motion.
