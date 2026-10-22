# Archivo de exintegrantes — 20 octubre 2026

## Decisiones confirmadas
- Máximo 15 integrantes activos por grupo.
- Al salir, acceso **solo lectura** al historial revelado **hasta la fecha de salida**. No a ciclos nuevos, borradores, notas ocultas ni herramientas del grupo.

## Implementación
- Migración `010_departure_archive`: `memberships.left_at` y backfill conservador para salidas anteriores sin fecha guardada.
- `leaveGroup` fija `left_at`; al reingresar se borra y al aprobarse se restablece `joined_at`.
- `myGroups` incluye antiguos grupos para ofrecer acceso desde onboarding.
- Rutas separadas `/history/[slug]` y `/history/[slug]/[cycleId]`: consultas SQL con membresía `left`, ciclo `revealed` y fecha de revelación anterior a `left_at`.
- No se reutiliza el layout activo ni sus Server Actions; la vista no tiene controles de escritura.

## Limitaciones y preguntas
- La migración no puede reconstruir fechas de salida históricas que nunca se guardaron. Se asigna la fecha de migración a membresías `left` anteriores; revisar si deben tener acceso al historial previo.
- Si alguien sale, reingresa y vuelve a salir, `memberships` conserva solo la última fecha de salida. Para modelar con precisión varios periodos de pertenencia hará falta una tabla de intervalos de membresía.
- Por seguridad, el acceso se limita a álbumes revelados **antes de salir**, no a futuras revelaciones. Confirmar si esa es la interpretación deseada.
- Las reseñas tardías no aparecen en la vista histórica: muestra las notas originales del momento de la revelación.

## Pruebas realizadas
- `npm run check:static`, `npm run test:smoke`, `npm run test:import-local`, `npm run test:csv-local`, `npm run test:former-local`: aprobadas.
- Pendientes: `next build`, Vitest, pruebas con PostgreSQL/Supabase de staging, pruebas Android/iPhone.
- No se modificó Supabase real ni estilos globales.
