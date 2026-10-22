# Música — Capa conservadora de intención de notas

## Implementado
- `src/lib/import/scoreIntent.ts`: examina el mensaje y los mensajes posteriores cercanos **del mismo autor** para identificar desmentidos, hipótesis e indicios de sarcasmo. No atribuye una puntuación por inferencia.
- El importador deja en revisión las puntuaciones con señales de negación, hipótesis o ironía; nunca las importa automáticamente.
- El prompt por ventanas pide al modelo distinguir nota real, sarcasmo, cita e hipótesis y conservar IDs de mensajes.
- Eliminado el recorte silencioso `.slice(0,8000)` al reconstruir reseñas. Las reseñas que exceden el límite quedan excluidas para revisión, preservando el texto completo en el borrador.
- Test nativo `npm run test:score-intent-local` con siete casos.

## Límites
- Esta capa es heurística y conservadora, **no es un detector fiable de sarcasmo**. Expresiones irónicas sin marcadores explícitos pueden seguir pasando y requieren la interpretación del modelo y revisión humana.
- El análisis real de OpenAI, Vitest, build Next.js y la integración con Supabase siguen sin verificarse.
- La regla de contexto cercano puede incluir otro tema; ante incertidumbre no registra la nota automáticamente.
- No se han ejecutado migraciones ni cambios en producción.

## Próximos hitos
1. Segunda pasada semántica por ciclo con evidencias y decisión de abstención.
2. Evaluación con ejemplos etiquetados por el propietario, anonimizados y con consentimiento del grupo.
3. Pruebas E2E y de permisos sobre PostgreSQL de staging.
