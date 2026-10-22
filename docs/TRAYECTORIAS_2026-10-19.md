# Música — Trayectorias de Oído

## Entregado

- Nueva entrada **Explorar perfiles musicales** desde Archivo.
- `perfiles`: todos los integrantes activos del club, con cantidad de reseñas reveladas; escala a grupos de más de cuatro.
- `perfiles/[memberId]`: cronología de puntuaciones originales, vínculo a cada disco y fragmento de reseña. Vista usable **sin IA**.
- Lectura longitudinal opcional **Lo que se repite. Lo que cambia.**: hasta tres tendencias con mínimo dos citas literales de DOS discos revelados distintos. Se genera al pulsar el botón, no de forma automática.
- Resultado cacheado en `ai_outputs` por club, integrante y huella SHA-256 de las 16 reseñas más recientes. Un cambio en esas reseñas invalida la lectura automáticamente.
- Preguntas para cualquier cantidad de integrantes: no hay supuestos de cuatro. Para coste limitado se analizan máximo 16 reseñas por integrante, explicitando cuando la lectura es parcial.
- Sin tablas ni dependencias nuevas. No se modifica la fuente, barra líquida, `globals.css`, `package.json` ni metadatos visuales de la app.

## Alcance y privacidad

- La carga requiere pertenecer al club; el objetivo debe ser integrante ACTIVO de ese club. No hay búsquedas públicas, perfiles globales ni cruce entre clubes.
- El SQL consulta exclusivamente ciclos `revealed` y reseñas `submitted_at IS NOT NULL AND late=false`; no consume borradores, notas de la semana, reseñas tardías, reevaluaciones ni conversaciones privadas.
- La IA no modifica notas, textos, autores, imágenes ni medias. Las citas se verifican literalmente contra los textos del servidor, los vínculos se construyen solo desde IDs reales y se exigen dos ciclos diferentes.
- Una frase interpretativa de la IA no es verificable con la misma precisión que una cita. El usuario conserva acceso directo al texto original. No se infieren rasgos de identidad ni se puntúa a las personas.
- Con más de 16 discos, la IA se limita a los 16 más recientes; la cronología presenta todos los originales.
- Al editar un original antiguo fuera de los últimos 16, la lectura sobre esos 16 sigue igual: no hay dependencia del original fuera de su alcance.
- Sin `OPENAI_API_KEY` solo se muestra la cronología; no se dispara ninguna llamada de pago.

## Comprobación ejecutada

- Validación AST de 136 archivos TS/TSX bajo `src` y `tests`, sin errores de análisis sintáctico.
- Prueba aislada ejecutada con TypeScript global: acepta dos testimonios reales de dos ciclos; rechaza duplicados de un mismo ciclo y citas inventadas.
- Comparación byte por byte con ZIP anterior: `globals.css`, `LiquidNav.tsx`, `layout.tsx` y `package.json` intactos.
- Archivo `tests/trajectory.test.ts` agregado con más casos Vitest, **aún no ejecutado**.

## Pendiente antes de producción

1. Instalar dependencias (`npm ci`) en CI o una máquina con acceso al registro. La instalación se bloqueó por conectividad en esta sesión; no se pudo completar `npm run typecheck`, `npm test` ni `npm run build`.
2. Probar desde Android/iPhone: acceso desde Archivo, tarjetas, scroll horizontal, texto ampliado, retorno a reseñas, VoiceOver/TalkBack y motion reducido.
3. Validar perfiles con 0, 1, 2, 16 y >16 reseñas y varios grupos con un mismo usuario, incluidos miembros retirados o pendientes.
4. Conectar llaves **solo en el servidor**, generar una lectura real y comprobar consumo de presupuesto. Revisar las interpretaciones contra las reseñas originales.
5. Considerar una política de consentimiento por grupo para activar análisis longitudinal de textos personales antes de desplegar esta función a usuarios reales.

## Archivos centrales

- `src/lib/domain/memberTrajectory.ts`
- `src/lib/ai/trajectoryCore.ts`
- `src/lib/ai/trajectory.ts`
- `src/app/g/[slug]/perfiles/page.tsx`
- `src/app/g/[slug]/perfiles/[memberId]/page.tsx`
- `src/app/g/[slug]/perfiles/trajectory.module.css`
- `tests/trajectory.test.ts`
