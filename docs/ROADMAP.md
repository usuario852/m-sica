# Hoja de ruta

> Mejoras priorizadas por **riesgo → dependencia → valor**. Cada línea es un PR pequeño. Nada se implementa sin aprobación.
> Vigente desde 2026-11-05.

## Fase 0 — Base segura (antes de cualquier funcionalidad)

| # | PR | Por qué | Depende de |
|---|---|---|---|
| 0.1 | Fuente de verdad (este PR): especificación, hoja de ruta, checklist, `CLAUDE.md`, índice histórico. | Evita trabajar con documentación vieja. | — |
| 0.2 | Bloquear migraciones fuera de producción contra la base de producción: `migrate()` solo corre si `VERCEL_ENV` es `production` o si una variable explícita lo permite; en Preview, si el esquema no coincide, falla con un mensaje claro. | Hoy un Preview comparte la base de producción y podría migrarla. | — |
| 0.3 | Separar Preview de producción en Vercel: `DATABASE_URL`, `CRON_SECRET` y clave o presupuesto de IA propios para Preview. | Requiere configuración del propietario (ver informe). | Configuración |
| 0.4 | Respaldo programado: workflow de GitHub Actions con `pg_dump` cifrado hacia almacenamiento privado, más un ensayo de restauración periódico sobre una base desechable. | Supabase Free no tiene copias automáticas recuperables. | Secreto en GitHub |
| 0.5 | Interruptor para el envío de historial de WhatsApp a IA externa (desactivado por defecto hasta decidir). | Decisión abierta en `PRODUCT_SPEC.md`. | — |

## Fase 1 — Cerrar brechas con la especificación

| # | PR | Depende de |
|---|---|---|
| 1.1 | Prueba automatizada: el promedio final no viaja al cliente antes de su paso en la revelación. | 0.2 |
| 1.2 | Presupuesto de IA **por club** (US$10/mes) además del tope global. | 0.2 |
| 1.3 | E2E con perfil WebKit/iPhone y Chrome Android emulados en CI. | — |
| 1.4 | Calendario configurable por club. | Decisión abierta |
| 1.5 | Turnos estrictos: definir y probar ausencias y salidas. | Decisión abierta |

## Fase 2 — Producto (requiere decisiones)
- El Rajao adaptado a cada grupo y con «recuerdos sociales autorizados».
- Permisos para activar la revelación además del propietario.
- Soporte de 1–5 clubes por persona (navegación, límites).
