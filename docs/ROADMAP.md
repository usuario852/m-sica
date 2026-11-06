# Hoja de ruta

> Mejoras priorizadas por **riesgo → dependencia → valor**. Cada línea es un PR pequeño. Nada se implementa sin aprobación.
> Vigente desde 2026-11-05.

## Fase 0 — Base segura (antes de cualquier funcionalidad)

| # | PR | Por qué | Depende de |
|---|---|---|---|
| 0.1 | Fuente de verdad (este PR): especificación, hoja de ruta, checklist, `CLAUDE.md`, índice histórico. | Evita trabajar con documentación vieja. | — |
| 0.2 | Sacar las migraciones del arranque de Next.js: proceso explícito y comprobable (`db:migrate` con control de destino y verificación del esquema), válido para desarrollo, pruebas y producción. | Hoy cualquier despliegue migra al arrancar. Contención actual: Preview bloqueado («Only build production»). | — |
| 0.3 | Separar Preview de producción en Vercel: `DATABASE_URL`, `CRON_SECRET` y clave o presupuesto de IA propios para Preview. | Requiere configuración del propietario (ver informe). | Configuración |
| 0.4 | Respaldo programado: workflow de GitHub Actions con `pg_dump` cifrado hacia almacenamiento privado, más un ensayo de restauración periódico sobre una base desechable. | Supabase Free no tiene copias automáticas recuperables. | Secreto en GitHub |

## Fase 1 — Cerrar brechas con la especificación

| # | PR | Depende de |
|---|---|---|
| 1.1 | Prueba automatizada: el promedio final no viaja al cliente antes de su paso en la revelación. | 0.2 |
| 1.2 | Presupuesto de IA **por club** (US$10/mes) además del tope global. | 0.2 |
| 1.3 | E2E con perfil WebKit/iPhone y Chrome Android emulados en CI. | — |
| 1.4 | Calendario por club: domingo 22:00 por defecto, ajustable por ciclo. | — |
| 1.5 | Turnos con plazo de 72 h desde la revelación anterior; quien no elige pierde el turno. | 1.4 |
| 1.6 | Revelación por el propietario o quien recomendó el álbum. | — |

## Fase 2 — Producto (requiere decisiones)
- El Rajao adaptado a cada grupo y con «recuerdos sociales autorizados».
- Soporte de 1–5 clubes por persona (navegación, límites).
