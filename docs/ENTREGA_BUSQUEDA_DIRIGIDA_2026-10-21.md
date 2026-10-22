# Música Lab: segunda investigación dirigida

## Cambio
La investigación posterior a la revelación realiza una segunda búsqueda web solamente cuando la cobertura de la primera es insuficiente. El segundo intento pregunta por categorías faltantes, fuentes regionales, sellos independientes y entrevistas, y evita repetir enlaces conocidos. Cada hallazgo o conexión se acepta únicamente cuando cita una URL incluida entre las fuentes devueltas por la herramienta de búsqueda; el modelo no puede inventar una fuente que pase el filtro.

## Seguridad y coste
La segunda llamada reserva presupuesto de manera independiente, tiene un timeout de 45 s y su error no elimina la primera investigación. Se almacena una sola investigación consolidada. Esto **no** verifica que cada fuente realmente respalde la afirmación; para eso sigue haciendo falta verificación de contenido. La segunda llamada solo se activa tras la revelación y cuando falta cobertura. No se modificó Supabase de producción.

## Pruebas
- `npm run check:static`: aprobado.
- `npm run test:semantic-local`: aprobado.
- `npm run test:queue-local`: aprobado.
- `npm run test:source-coverage-local`: usar `node --experimental-strip-types tests/source-coverage-local.mjs`: 12 aserciones.
- `npm run test:research-followup-local`: 10 comprobaciones estructurales.
- `src/lib/ai/research.ts`: transpilación sintáctica con TypeScript global, sin diagnósticos.

## Pendiente
No se han ejecutado llamadas reales de búsqueda, `next build`, Vitest ni integración de PostgreSQL. El seguimiento de coste de la segunda llamada depende de la exactitud de las métricas del proveedor. Hay que comprobar en staging las cuotas y la duración máxima de ejecución de Vercel Hobby antes de activar la investigación profunda en producción.
