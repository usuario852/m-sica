# Música Lab — evaluación semántica sintética (20-10-2026)

## Alcance ejecutado
- Nuevo banco ejecutable `tests/semantic-eval-local.mjs` con 12 conversaciones ficticias, sin chats reales ni llamadas a proveedores.
- Evalúa `assessScoreIntent` y `suggestExplicitCorrection` directamente desde los módulos TypeScript usados por el importador.
- Categorías: notas explícitas, sarcasmo, hipótesis, atribución, cambios de álbum, correcciones y evidencia ausente.
- Línea base observada: **10/12**. Fallaron una negación posterior a un enlace de otro álbum y una risa tratada automáticamente como ironía.
- Tras corregir ambos: **12/12**. El criterio de una risa aislada ahora no basta para inferir sarcasmo; un enlace nuevo marca una frontera contextual.
- Se actualizó el test antiguo de risa para alinearlo con la política más conservadora.
- El nuevo comando `npm run test:semantic-local` se ejecutará en CI.

## Interpretación correcta
Estos 12/12 miden **casos sintéticos del triage determinista**, no comprensión de un modelo OpenAI ni precisión en WhatsApp real. No se hicieron llamadas a OpenAI ni cambios en Supabase. El resultado no justifica afirmar una tasa de precisión real.

## Verificación adicional
Se ejecutaron correctamente los comandos `test:score-intent-local`, `test:rating-context-local`, `test:cycles-local`, `test:evidence-local`, `test:smoke`, `test:import-local`, `test:csv-local` y `check:static`.

## Pendiente
1. Ampliar la muestra con cientos de casos diversos y negativos adversariales, sin depender solo de frases exactas.
2. Ejecutar una segunda revisión semántica con un modelo real y medir precisión, recall y abstenciones, una vez existan credenciales y entorno seguro.
3. Ejecutar `npm ci`, `npm test`, `npm run typecheck`, `npm run build`, staging PostgreSQL y pruebas Android/iPhone.
4. Verificar fronteras de álbum con enlaces cortos, recomendaciones sin URL y cambios de tema informales.

## Garantías
No se cambió la tipografía, `globals.css`, la navegación, las reseñas históricas ni el esquema de base de datos.
