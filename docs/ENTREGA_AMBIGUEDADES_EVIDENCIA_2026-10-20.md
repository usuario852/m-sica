# Música — Evidencias y notas ambiguas

## Implementado
- La importación por ciclos conserva, en el borrador privado del propietario, los mensajes originales seleccionados para cada reseña (ID, autor, fecha/hora y texto).
- Cada reseña muestra un desplegable «Ver mensajes originales de WhatsApp».
- Si aparecen varias puntuaciones explícitas distintas del mismo autor cerca de la reseña, la nota queda pendiente; el propietario elige entre mensajes fuente o introduce una corrección manual.
- La elección de evidencia se valida en servidor contra las opciones del borrador; no se confía en IDs arbitrarios enviados por el formulario.
- El texto original no puede editarse desde el formulario del importador. Las reseñas superiores a 8.000 caracteres se conservan íntegramente en el borrador y se excluyen de la importación para evitar truncado silencioso.
- Se corrigió un error sintáctico preexistente al final de `src/lib/migrations.ts` que impedía parsear el archivo.

## Límites conocidos
- La ambigüedad se detecta heurísticamente por proximidad de autor, ID y tiempo (20 minutos, seis mensajes). No resuelve automáticamente referencias que cruzan ciclos distantes.
- El texto original se guarda en el borrador de importación del grupo. Debe borrarse el borrador tras finalizar la revisión, y no exponerse a participantes no autorizados.
- La edición de una nota manual sigue siendo una decisión explícita del propietario; no equivale a evidencia automática.
- No se ejecutaron llamadas reales de OpenAI ni pruebas integrales con Supabase.

## Pruebas ejecutadas
- `npm run test:evidence-local`: 5/5 aserciones.
- `npm run test:cycles-local`: 7 aserciones.
- `npm run test:import-local`: correcto.
- `npm run test:smoke`: 17 aserciones.
- `npm run check:static`: correcto.
- Análisis sintáctico de 134 archivos TS/TSX: 0 diagnósticos.

## Antes de producción
Ejecutar `npm ci`, `npm run typecheck`, `npm test`, `npm run build` y probar un chat real en staging. No ejecutar migraciones directamente en la base de datos con historial real sin copia de seguridad.
