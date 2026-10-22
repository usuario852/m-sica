# Música — Contexto conversacional de notas

## Implementado
- Detecta expresiones explícitas de rectificación entre dos notas distintas del mismo autor y día.
- No propone una corrección si entre las dos notas aparece un enlace identificable de recomendación de otro álbum.
- Requiere proximidad temporal y orden de mensajes; la sugerencia es informativa y nunca aplica la nota automáticamente.
- Presenta la sugerencia y su motivo en la revisión del propietario, junto a las opciones y evidencia original desplegable.
- Conserva la revisión obligatoria en el servidor y no altera reseñas históricas ni promedios.

## Pruebas
- `npm run test:rating-context-local`: seis casos aprobados.
- `npm run test:evidence-local`, `npm run test:cycles-local`, `npm run test:import-local`, `npm run test:smoke`, `npm run check:static`: aprobados.

## Límites
Esto es una heurística de evidencia, no una comprensión semántica completa. No se han probado llamadas reales a OpenAI, `next build`, Vitest completo ni PostgreSQL. No se ha tocado Supabase. Para lograr una interpretación robusta de ironía, referencias cruzadas y correcciones implícitas se requiere una segunda lectura contextual por IA, con evaluación sobre chats anonimizados y verificación de fuentes.
