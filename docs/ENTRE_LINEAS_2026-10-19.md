# Música — ENTRE LÍNEAS (actualización del 19 de octubre de 2026)

## Alcance entregado

- Nueva sección **Entre líneas** en `/g/[slug]/archive/[cycleId]`, únicamente tras la revelación.
- Botón explícito «Analizar nuestras reseñas». No se envían reseñas a la IA por visitar la pantalla.
- Interpretación individual de cada reseña original: idea central, aspectos destacados, reservas y estilo argumentativo.
- Coincidencias y contrastes musicales solo con **dos testimonios literales distintos**. Las citas se verifican carácter por carácter con el contenido guardado. Un testimonio inexistente no aparece.
- Ni el nombre, ni el color, ni la nota de alguien provienen de la respuesta del modelo: se vuelven a tomar de PostgreSQL.
- Solo se consultan reseñas del propio grupo, que estén entregadas y cuyo ciclo se haya revelado; las reseñas tardías se excluyen de esta lectura histórica.
- Se utiliza `ai_outputs` ya existente (sin migración nueva). Caché por ciclo y hash SHA-256 del contenido, nota, autor y color: una corrección histórica autorizada invalida automáticamente la lectura anterior.
- Un grupo de 1 a 15 personas se analiza en una llamada; para grupos mayores, se generan perfiles en lotes y las coincidencias se comparan por secciones, declarando ese alcance.
- Se corrigió también el orden de comprobación de permisos de la función `summarize`: el resumen no se recupera de caché antes de validar el acceso.

## Límites y seguridad

1. La IA interpreta, pero no puede demostrar automáticamente que cada paráfrasis sea semánticamente exacta. Las citas sí se verifican literalmente. El texto original permanece debajo para contrastarlo.
2. Reseñas extensas: se analizan extractos del comienzo y el final; se muestra un aviso cuando ocurre. Esto limita el alcance de la interpretación; **no** modifica ni recorta la reseña guardada.
3. No se califica la calidad personal o intelectual del autor. No se infieren características privadas ni se incorporan conversaciones de WhatsApp a este análisis.
4. El análisis no se comparte entre grupos, no cambia notas ni promedios y no desbloquea reseñas antes del Wrapped.
5. Para grupos de más de 15 integrantes hay más llamadas secuenciales. Es necesario migrar esa ruta a procesamiento incremental/cola antes de usarla con grupos grandes en un despliegue con límites de ejecución estrictos.
6. Dos peticiones simultáneas de generación del mismo ciclo podrían realizar llamadas duplicadas; la caché evita repeticiones una vez completada la primera. Antes del lanzamiento conviene añadir exclusión mutua entre generaciones.
7. Con `OPENAI_API_KEY` ausente, la interfaz informa que está pendiente de conexión. Las reseñas y el archivo continúan funcionando.

## Configuración pendiente (sin entregar claves)

En el hosting, después de probar sobre copia de Supabase: `DATABASE_URL`, `OPENAI_API_KEY`, `AI_MODEL`, `AI_MONTHLY_BUDGET_USD` y `AI_DAILY_USER_CAP_USD`. La función utiliza el presupuesto integrado existente y el modelo configurado; no añade proveedores ni dependencias.

## Pruebas realizadas y pendientes

- Ejecutada una comprobación de los validadores puros: citas literales, rechazo de citas inventadas, autores inexistentes, atribución de notas y necesidad de dos citas para coincidencias/contrastes.
- Verificación sintáctica de todos los archivos `.ts` y `.tsx`; typecheck del validador puro con TypeScript global.
- **Sin** build real de Next.js ni Vitest completo: este entorno no dispone de dependencias npm instaladas.
- **Sin** prueba de llamada real a OpenAI, ni pruebas en Android/iPhone, ni despliegue en Supabase.

Para validarlo en tu equipo o CI: `npm ci`, `npm run typecheck`, `npm test`, `npm run build`. Comprobar el recorrido con 1, 4, 15 y 16 miembros, reseñas largas, importaciones históricas corregidas, miembros ajenos y ciclos aún sin revelar.

## Archivos principales

- `src/lib/ai/reviewReadingCore.ts`: validación pura de respuestas.
- `src/lib/ai/reviewReading.ts`: autorización, selección, caché y generación.
- `src/components/ReviewReadingPanel.tsx`: presentación integrada en el estilo existente.
- `src/app/actions.ts`: acción de generación autorizada.
- `src/app/g/[slug]/archive/[cycleId]/page.tsx`: vista post-revelación.
- `tests/review-reading.test.ts`: pruebas Vitest a ejecutar con las dependencias.
