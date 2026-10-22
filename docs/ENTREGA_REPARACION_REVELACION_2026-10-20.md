# Entrega — recuperación idempotente de revelación

## Problema
El ciclo se marcaba como `revealed` dentro de una transacción. La creación del siguiente ciclo ocurría después. Si el proceso fallaba en medio, un reintento veía el estado `revealed` y retornaba `already: true` sin asegurarse de que el próximo ciclo existiera.

## Cambio
`revealCycle` ejecuta ahora `ensureOpenCycle` después de la transacción tanto en el primer intento como en los reintentos. `ensureOpenCycle` bloquea el grupo, reutiliza el ciclo abierto si existe y crea uno solo si falta. Así se repara una interrupción sin repetir el evento de revelación ni las notificaciones.

## Prueba añadida
`tests/reveal.test.ts`: revela el ciclo, simula la caída eliminando el ciclo siguiente, repite la revelación y comprueba que se crea exactamente un ciclo abierto y que el evento histórico permanece único. El test está añadido, pero no fue ejecutado con Vitest por falta de dependencias instaladas.

## Comprobaciones que sí se ejecutaron
- `npm run check:static` — pasa.
- `npm run test:import-local` — pasa.
- `npm run test:smoke` — pasa (17 aserciones).
- `npm run test:csv-local` — pasa (7 aserciones).
- La higiene del paquete verifica que no haya `node_modules`, archivos `.env` ni una app duplicada anidada.

## Pendiente
El entorno no pudo instalar npm deps (errores de DNS `EAI_AGAIN` anteriormente; la instalación reciente agotó el tiempo). No hay confirmación todavía de Vitest completo, `npm run typecheck`, `next build` ni pruebas físicas en dispositivos. No se modificó la base Supabase de producción, la tipografía ni los estilos globales.
