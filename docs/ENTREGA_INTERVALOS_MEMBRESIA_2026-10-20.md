# Música — membresías por intervalos

## Reglas implementadas
- Máximo 15 integrantes activos por grupo (regla existente).
- La visibilidad de un ciclo revelado se determina **exclusivamente por la fecha de revelación** dentro de un intervalo semiabierto `[joined_at, left_at)`.
- Reingresar crea un periodo nuevo; los huecos entre periodos nunca conceden acceso retroactivo.
- Salir cierra el periodo activo en la misma transacción que cambia la membresía.
- El archivo de exintegrantes, su detalle, el archivo de integrantes activos, la ficha de un álbum revelado y la revelación verifican intervalos. `getRevealPayload` verifica intervalos en la consulta de autorización.
- Se aplica el filtro también a estadísticas generales del grupo, pero **otras consultas analíticas y endpoints antiguos aún necesitan auditoría exhaustiva de aislamiento temporal**.

## Migración
`011_membership_periods` crea una tabla con índice único parcial para impedir dos intervalos abiertos de la misma persona en el mismo grupo. Rellena **un único intervalo conocido** por membresía histórica. La base anterior no guardaba entradas/salidas repetidas: NO se pueden reconstruir periodos pasados desconocidos automáticamente. En grupos con reingresos anteriores a esta migración hay que revisar manualmente la cronología antes de desplegar.

## Verificaciones
- `npm run test:membership-local` ejecuta seis aserciones de fechas y el verificador del archivo de exintegrantes.
- `npm run check:static` añade doce comprobaciones de integración estática.
- Pendientes: build completo, pruebas Vitest, PostgreSQL de staging, revisión de todas las consultas derivadas, pruebas de concurrencia y móviles.

**No ejecutar la migración sobre Supabase de producción sin copia de seguridad, ensayo en staging y comprobación del backfill.**
