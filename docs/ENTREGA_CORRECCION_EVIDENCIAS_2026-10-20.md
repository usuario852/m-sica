# Música — vinculación de evidencia y corrección histórica

## Entregado
- La bandeja de WhatsApp permite seleccionar una reseña del mismo autor y vincular una nota omitida por ID de mensaje.
- Se conserva la evidencia textual original y se retira de pendientes al confirmar.
- El ciclo importado guarda su ID real, permitiendo correcciones posteriores mientras se conserve el borrador.
- Si la reseña ya fue importada, la corrección exige que sea una reseña importada, registra una revisión de la nota anterior y un evento de auditoría. No altera el cuerpo original.
- Los promedios históricos que se calculan dinámicamente desde `reviews.rating` reflejarán la nota corregida. Las instantáneas ya generadas (p. ej. Wrapped) no se regeneran automáticamente.

## Restricciones
- No se permite cambiar la nota de reseñas creadas directamente en Música mediante esta herramienta.
- Para borradores antiguos sin `importedCycleId`, hay que volver a analizar WhatsApp antes de corregir tras la importación.
- La evidencia disponible depende de los mensajes que se seleccionaron en la importación; no se reconstruyen mensajes ausentes.
- El historial se conserva en `review_revisions` y `audit_events`, pero no se guardan íntegramente los textos de WhatsApp en el evento de auditoría.
- Pendiente: pruebas integradas PostgreSQL, TypeScript completo, Next build, IA real, y actualización coherente de cachés/instantáneas históricas.

## Seguridad
No se ha conectado a Supabase de producción. Antes de aplicar a datos reales se necesita ensayo en staging y copia de seguridad.
