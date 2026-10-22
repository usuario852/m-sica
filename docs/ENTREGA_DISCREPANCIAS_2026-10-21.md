# Música — Comparación de fuentes en disputa

## Implementado
- `src/lib/ai/researchDisputes.ts`: validador conservador de pares de afirmaciones; exige dos URLs distintas procedentes de resultados web y que ambas afirmaciones estén presentes en hallazgos previamente filtrados. Rechaza URLs aportadas sin consulta, fuentes inventadas, duplicados y afirmaciones sin procedencia.
- `src/lib/ai/research.ts`: instrucción estructurada para recopilar versiones incompatibles y sus evidencias; consolida propuestas de primera y segunda búsqueda y las guarda en `AlbumResearch.disputes`. Mantiene el formato de caché versión 1 y la compatibilidad con investigaciones antiguas.
- `src/app/g/[slug]/album/[albumId]/page.tsx`: vista editorial de discrepancias desplegable tras la revelación, con enlaces de ambas versiones y aviso explícito de que el contenido no ha sido contrastado independientemente.
- `tests/research-disputes-local.mjs`: siete aserciones nativas y script `npm run test:disputes-local`.

## Verificación ejecutada
- `npm run test:disputes-local`: 7/7.
- `npm run test:source-coverage-local`: 12/12.
- `npm run test:research-followup-local`: 10/10.
- `npm run check:static`: aprobado.
- `npm run test:semantic-local`: aprobado.

## Límites pendientes
- Una URL citada por la herramienta no demuestra que la afirmación esté respaldada por el texto real de la página. Las discrepancias se presentan como **propuestas documentales**, no como hechos verificados.
- No se ha probado con llamadas reales de OpenAI ni se ha ejecutado `next build`, Vitest global o pruebas en dispositivos.
- La salida del modelo puede omitir discrepancias; el sistema nunca inventa versiones para rellenar.
- No se aplicaron migraciones ni se modificó Supabase.
