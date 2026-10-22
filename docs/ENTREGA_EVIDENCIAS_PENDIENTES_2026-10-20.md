# Música — Bandeja de evidencias pendientes

## Implementado
- Detección independiente de mensajes con posibles notas que no fueron citados en la primera extracción de IA.
- Conservación de observaciones de la segunda lectura que no quedaron vinculadas a reseñas.
- Bandeja desplegable, visible solo al propietario en la pantalla de importación, con autor, fecha, identificador, texto íntegro y motivo.
- Límite de 100 evidencias visibles por borrador y contador de restantes. Si hay más, se pide importar un periodo menor; no se descartan silenciosamente.
- No asigna álbum, nota ni autor automáticamente, no altera reseñas ni producción.
- Solo inspecciona los mensajes musicales preseleccionados para procesamiento, no el chat completo no autorizado.
- Nueva regresión ejecutable con Node y paso adicional de CI.

## Validación local
- `npm run test:unresolved-local`: 7/7 aserciones.
- `npm run check:static`: correcto.
- `npm run test:semantic-local`: correcto.
- `npm run test:semantic-review-local`: correcto.
- `npm run test:import-local`: correcto.
- `npm run test:smoke`: correcto.
- Sintaxis de TS/TSX analizada con compilador global; no equivale a build Next.js.

## Pendiente
- Integración con OpenAI real y PostgreSQL de staging.
- Validación completa de TypeScript, Vitest y build de Next.js con dependencias.
- Una acción guiada para vincular evidencias a un álbum/reseña concreta; por ahora el propietario usa las herramientas de corrección existentes.
- Evaluar sensibilidad y falsos positivos con conversaciones sintéticas más variadas.
