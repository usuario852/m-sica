# Música — Estabilización de integridad (19 oct 2026)

## Cambios de código
- `reassignReview` bloquea la fila del ciclo antes de cambiar autoría; evita competir con una revelación simultánea.
- La reasignación verifica que existe una reseña de origen antes de modificar escucha o reacciones.
- `assignOrphanReview` valida que la nota respeta la escala 1–10 con medios puntos y que la reseña no está vacía ni excede 8000 caracteres; normaliza el top.
- `scripts/check-integrity.mjs` añade ocho comprobaciones estáticas reproducibles.

## Comprobaciones ejecutadas
- `node scripts/check-invariants.mjs`: 4 comprobaciones estáticas superadas.
- `node scripts/check-integrity.mjs`: 8 comprobaciones estáticas superadas.
- `npm ci --offline`: no pudo completarse; falta `zod-4.6.7.tgz` en la caché. No se ejecutaron `next build`, `tsc` ni Vitest.

## Riesgos y próximos pasos
- Pruebas de transacciones concurrentes (revelar vs reasignar, dos envíos simultáneos).
- Pruebas reales de aislamiento entre grupos y de permisos de propietario.
- Backups y restauración de Supabase en staging antes de cualquier despliegue.
- Validar importaciones de WhatsApp, permisos de imágenes y Wrapped en Android/iPhone.
- Las comprobaciones estáticas NO prueban el comportamiento de la base de datos.

No se han cambiado las fuentes, `globals.css`, la navegación ni la base Supabase de producción. No incluir claves de producción en el ZIP.
