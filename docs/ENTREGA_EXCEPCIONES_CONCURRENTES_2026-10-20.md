# Entrega — Excepciones concurrentes e idempotentes

Fecha: 2026-10-20

## Correcciones

- `grantException` ejecuta la lectura del ciclo con `FOR UPDATE` dentro de la misma transacción que valida rol, estado, membresía y reseñas entregadas.
- Conceder la misma excepción con el mismo motivo es una operación idempotente: no duplica notificaciones ni auditoría, incluso si la persona entregó después de la primera concesión.
- Cambiar el motivo existente actualiza el registro y deja un evento `exception_updated` sin enviar una nueva notificación de concesión.
- `revokeException` bloquea el ciclo, valida rol/estado dentro de la transacción, y si no existe la excepción no crea una auditoría ficticia.
- Se añadieron tres regresiones Vitest para idempotencia, actualización/revocación y carreras entre excepción y revelación.

## Verificación ejecutada

- `npm run check:static`: PASS (incluye 12 controles de integridad administrativa).
- `npm run test:smoke`: PASS (17 aserciones).
- `npm run test:import-local`: PASS.
- Análisis sintáctico con TypeScript `transpileModule`: 151 archivos `.ts/.tsx`, 0 diagnósticos.
- ZIP: integridad verificada; una sola raíz de aplicación y sin `node_modules` ni archivos `.env` reales.

## Pendiente

Las nuevas pruebas Vitest se incorporaron al código pero no se ejecutaron porque `vitest` no está instalado en este entorno. Tampoco están certificados `npm test`, `npm run typecheck`, `npm run build`, Playwright E2E completo, transacciones reales en PostgreSQL/Supabase de staging ni pruebas físicas Android/iPhone. La conectividad al registro npm ha fallado en intentos previos.

No se modificó la base Supabase de producción ni los estilos, la tipografía o la navegación visual.
