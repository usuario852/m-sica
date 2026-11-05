# Checklist de liberación

> Condiciones para aprobar que un cambio llegue a producción. Si una casilla no se puede marcar, el PR no se fusiona.
> Vigente desde 2026-11-05. Reemplaza las listas de liberación de los documentos históricos.

## A. Antes de abrir el pull request
- [ ] Rama propia desde `main` actualizado (nunca commits directos a `main`).
- [ ] Un solo objetivo por PR; sin funcionalidades no aprobadas.
- [ ] Sin cambios en la identidad visual, salvo correcciones aprobadas.
- [ ] Sin credenciales, cadenas de conexión, tokens ni conversaciones privadas en el diff, los commits o los logs.

## B. Pruebas (con evidencia en el PR)
- [ ] `npx tsc --noEmit -p .` sin errores.
- [ ] `npm test` (Vitest) en verde: número de pruebas indicado.
- [ ] `npm run check:static` en verde.
- [ ] E2E (`scripts/run-e2e.sh`, base local desechable) en verde cuando el cambio toca pantallas o flujos.
- [ ] Prueba nueva o actualizada que cubre el cambio concreto.
- [ ] CI de GitHub Actions (`ci.yml`) en verde sobre el último commit del PR.

## C. Base de datos
- [ ] ¿El PR añade o cambia una migración? Si **no**, pasar a D.
- [ ] La migración es aditiva o tiene plan de reversión escrito en el PR.
- [ ] Se ensayó sobre una base **aislada** (local, CI o el proyecto de pruebas), nunca sobre producción.
- [ ] Respaldo de producción hecho y verificado **antes** del despliegue (`pg_dump` o copia equivalente), con fecha en el PR.
- [ ] El Preview de este PR **no** apunta a la base de producción (ver D).

## D. Preview
- [ ] El Preview usa una `DATABASE_URL` distinta de producción. Mientras no exista, no se revisa el Preview con datos y el PR lo indica.
- [ ] Revisado en Safari iPhone y Chrome Android (o se declara pendiente).

## E. Aprobación y despliegue
- [ ] El PR describe riesgos, evidencia y resultados.
- [ ] **Aprobación explícita del propietario** en el PR o en el chat.
- [ ] Tras fusionar: el despliegue de producción de Vercel queda `READY` en el commit fusionado.
- [ ] Comprobación rápida en producción (inicio de sesión, portada del club, sin errores en `get_runtime_errors`).
- [ ] Si algo falla: volver al despliegue anterior en Vercel («Instant Rollback») y avisar.
