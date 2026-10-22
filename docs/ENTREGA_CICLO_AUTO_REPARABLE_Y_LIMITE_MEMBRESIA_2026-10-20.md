# Entrega: recuperación del ciclo y límite de miembros

## 1. Recuperación idempotente de revelación
Después de la transacción de `revealCycle`, se llama siempre a `ensureOpenCycle`, incluso si el ciclo ya estaba revelado. Si hubo una caída después del commit y antes de crear el siguiente turno, un reintento repara el estado; si el siguiente ciclo ya existe, se reutiliza. No se duplica `reveal_events` ni se vuelve a emitir la notificación de revelación.

Prueba añadida: `tests/reveal.test.ts` simula que falta el siguiente ciclo y confirma que el reintento lo recrea una sola vez.

## 2. Máximo provisional de 15 integrantes
`MAX_ACTIVE_GROUP_MEMBERS = 15` se aplica en `decideJoin`. La operación ahora bloquea el grupo y verifica otra vez el rol del propietario dentro de la transacción. El recuento y la aprobación quedan serializados por grupo para evitar que dos aprobaciones simultáneas superen el máximo.

Prueba añadida: `tests/auth.test.ts` comprueba que el grupo puede alcanzar 15 integrantes activos y que la aprobación del número 16 se rechaza.

**Decisión pendiente del propietario del producto:** en conversaciones anteriores se mencionó tanto no limitar miembros como usar 15 como máximo provisional. El código deja el número en una constante única para que sea fácil cambiarlo cuando se confirme la política.

## 3. Verificaciones ejecutadas
- `npm run check:static`: PASS.
- `npm run test:import-local`: PASS.
- `npm run test:smoke`: PASS, 17 aserciones.
- `npm run test:csv-local`: PASS, 7/7.
- Compilación integral de Next, Vitest, typecheck global, E2E con Chromium y pruebas de staging: pendientes porque no se pudo instalar la totalidad de dependencias en este entorno.

No se modificó Supabase de producción, la tipografía, `globals.css`, la navegación líquida ni las animaciones.
