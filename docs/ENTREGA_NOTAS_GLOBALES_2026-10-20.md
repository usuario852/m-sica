# Música Lab — Notas globales y diagnóstico de bloqueos

## Cambio ejecutado
- `src/lib/import/ratings.ts`: cuando un mensaje puntúa un aspecto musical, la nota del álbum solo se extrae si está etiquetada explícitamente como `disco`, `álbum`, `nota global` o `nota final`. Se evita tomar la primera puntuación parcial como nota histórica.
- `src/lib/import/scoreIntent.ts`: una nota global claramente etiquetada deja de marcarse como ambigua únicamente porque en el mismo mensaje existe otra puntuación de producción.
- `tests/semantic-eval-local.mjs`: nuevas comprobaciones de extracción real de 6 como nota del disco frente a 10 de producción, y abstención ante un 10/10 solo de producción.

## Evidencia
- Banco sintético: 17/17 casos superados (prueba determinista, no modelo OpenAI).
- `npm run check:static`: correcto.
- `npm run test:import-local`: correcto.
- `npm run test:smoke`: correcto.
- `npm run test:rating-context-local`: correcto.

## Pendientes bloqueantes
- `npm ci`, `npm run typecheck`, `npm test`, `npm run build` y E2E con PostgreSQL no están certificados.
- Sin llamadas reales a OpenAI ni pruebas sobre chats privados.
- No se modificó Supabase ni CSS global.

## Limitaciones de la heurística
- La expresión de nota global solo cubre patrones explícitos. La frase «producción 10, disco flojito, un 6 para mí» debe seguir siendo una duda hasta evaluación semántica.
- La validación de evidencia y el control de privacidad deben mantenerse antes de guardar datos históricos.
