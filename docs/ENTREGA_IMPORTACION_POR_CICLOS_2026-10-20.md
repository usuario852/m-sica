# Música — Importación profunda por ciclos

## Decisiones de producto
- Administración histórica: se pueden corregir metadatos y atribución, sin modificar reseñas originales reveladas.
- WhatsApp: análisis profundo por fragmentos de ciclo; las ambigüedades se revisan en el borrador, no se importan silenciosamente.
- Texto de reseñas: se reconstruye a partir de mensajes originales, no del texto inventado por la IA.

## Cambios
- `src/lib/import/cycleWindows.ts`: agrupa mensajes en torno a enlaces de álbum y los divide en ventanas de 18.000 caracteres sin cortar el contenido de ningún mensaje.
- `src/lib/domain/importer.ts`: hace una llamada por ventana (máximo 24), añade metadatos verificables de enlaces, descarta referencias a IDs fuera de la ventana y fusiona resultados repetidos.
- Mensajes individuales mayores que una ventana no se envían parcialmente; quedan contabilizados en diagnóstico para revisión manual. Las reseñas guardadas mantienen el límite anterior de 8.000 caracteres.
- Si faltan título o artista, el borrador indica que deben confirmarse antes de importar.
- `tests/cycle-windows-local.mjs`: prueba nativa reproducible sin Vitest.

## Limitaciones y riesgos
- Este cambio puede consumir más llamadas de IA y elevar el coste de la importación. La importación requiere aprobación del propietario y no se ejecuta en cada visita.
- Un ciclo que supere una ventana puede necesitar consolidación manual; el algoritmo no garantiza reconstrucción perfecta de todas las reseñas.
- La segunda revisión automática de ambigüedades y la visualización de evidencias por campo todavía no están implementadas.
- No se han ejecutado llamadas reales a OpenAI ni la compilación completa de Next.js. No desplegar sin probar en staging con respaldo de Supabase.
