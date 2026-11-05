> **Histórico desde 2026-11-05.** Lo vigente está en [`PRODUCT_SPEC.md`](PRODUCT_SPEC.md) y [`RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md). Desde esta fecha, las migraciones 007–017 ya están aplicadas en producción.

# Estado verificado — Música / Oído — 22 de octubre de 2026

**Autoridad:** este documento sustituye como estado vigente a `docs/QA_RELEASE_STATUS.md`, `docs/ESTADO.md` y a los porcentajes narrativos anteriores (76 % / 67 % / 30 %), que no eran mediciones. Todo lo marcado **PROBADO** se ejecutó en esta sesión; lo marcado **PENDIENTE EXTERNO** necesita acceso que aquí no hubo (Vercel, Supabase real, OpenAI de pago, teléfonos).

## 1. Punto de partida

| Entrada | SHA-256 |
|---|---|
| `MUSICA_01_ORIGINAL_RECIBIDO.zip` | `5bb66f37a393d902da215cd700e8527fd3e80b4973f77f2e99bf3b1119dce406` (coincide) |
| `MUSICA_02_AVANZADO_ULTIMO_ZIP_VERIFICABLE.zip` | `4424a64a6e819b979629b25803cd5b8304cd2aa8e94f5054104f841d120f3ab7` (coincide) |

Estado real del avanzado al recibirlo: `npm ci` correcto; **typecheck con 9 errores; `next build` fallaba**; Vitest 110/114; `check:static` fallaba en CI; el E2E no podía ejecutarse. Las correcciones "declaradas pero no transferidas" (leases de cola, migración 015, etc.) **no estaban** en el ZIP: se reimplementaron aquí con pruebas.

Entorno: Node 22.22.0, npm 10.9.4, PostgreSQL 16.15 local (staging desechable), Chromium 1194 (Playwright).

## 2. Evidencia ejecutada (desde copia limpia del paquete final: `git archive` → `npm ci`)

| Comando | Resultado |
|---|---|
| `npm ci` | OK |
| `npx next typegen && npm run typecheck` | OK, 0 errores |
| `npm test` (PGlite) | 30 archivos, **142/142** |
| `PG_TEST_URL=… npm run test:pg` (PostgreSQL 16 real) | 17 migraciones con 4 instancias concurrentes + **142/142** |
| `npm run check:static` | OK (incluye nuevo check de crons Hobby) |
| 18 scripts `test:*-local` | 18/18 OK |
| `npm run build` | OK |
| `MUSICA_ALLOW_E2E_RESET=1 E2E_PG_ADMIN_URL=… npm run e2e` | **33/33** (build de producción, PostgreSQL desechable, Chromium móvil 360–390 px) |
| `E2E_PG_ADMIN_URL=… bash scripts/backup-restore-drill.sh` | restauración idéntica en 33 tablas (filas + hash) y la app arranca sobre la copia |

Cada corrección de abajo tiene una prueba que **falla con el código anterior y pasa con el nuevo** (comprobado con `git stash`), salvo donde se indica.

## 3. Cambios de esta sesión

1. **Compilación**: `await` fuera de función async (`actions.ts`), variable `opts` inexistente en `albumTrivia`, bloque JSX duplicado en el importador, tipo de `Request` en subida de portadas, imports `.ts`.
2. **Importador**: ciclo duplicado cuando el mismo disco aparecía en dos ventanas de análisis; **aprobación concurrente** devolvía error SQL crudo (reproducido en PostgreSQL real con 6 aprobaciones simultáneas) → lock de grupo, idempotente.
3. **Migraciones concurrentes**: con 4 instancias arrancando a la vez fallaban 3 → lock asesor transaccional (compatible con el pooler de Supabase).
4. **Visibilidad histórica** (decisión del propietario, ver §4): una sola regla SQL (`src/lib/domain/visibility.ts`) aplicada en revelación, archivo, estadísticas, juegos, récords, trayectorias, Wrapped, contexto de Oído, investigación/ficha, inicio, miembros, revelación pendiente y archivo de exintegrantes. Antes: el **historial importado era invisible para todos** (incluido el propietario) y un reingresante veía el periodo en que estuvo fuera por juegos, récords y trayectorias.
5. **Oído — modelo manual por función** (`AI_MODEL_WHATSAPP`, `AI_MODEL_RESEARCH`, `AI_MODEL_WRITING`, `AI_MODEL_LIGHT`), precios por modelo (`AI_PRICES_JSON`) y registro del modelo realmente usado.
6. **Oído — cola** (migración 014): lease con token (un worker vencido no completa el trabajo de otro), re-encolado por evento (edición de álbum, fuentes, importación), circuit breaker tras fallos repetidos, máximo de intentos también por timeouts, y **disparo por eventos** con `after()` en lugar de depender de un cron de 10 min.
7. **Vercel Hobby**: el `vercel.json` recibido (`0 * * * *`, `*/10 * * * *`) **hace fallar el despliegue en Hobby** (documentación oficial: solo crons diarios). Ahora: crons diarios + planificador horario gratuito opcional (`.github/workflows/scheduler.yml`) + procesamiento oportunista al navegar. Nuevo check de CI lo impide.
8. **Recordatorios**: envío duplicado bajo concurrencia (P1-07) → reclamación atómica antes de enviar; si falla la entrega se reintenta. Por preferencia del propietario solo se envía el aviso de **24 h**; el de 4 h queda opcional (`REMINDER_FINAL_HOURS`).
9. **Corrección histórica de notas importadas** (migración 015): acción del propietario con motivo obligatorio; cambia la nota (media, rankings y Wrapped se recalculan) pero **nunca el texto**; revisión anterior, auditoría, cachés invalidados y **aviso discreto** visible en el archivo. También quedan registradas las correcciones por evidencia de WhatsApp y por reimportación.
10. **Revelación pendiente** (migración 016): se marcaba "vista" al abrirla → ahora cuenta como vista al llegar al final y **se reanuda** en la escena donde quedó (verificado en navegador).
11. **Protección de origen**: comparaba con `new URL(req.url).origin`, que tras proxy/`next start` es `localhost` → rechazaba con 403 **todas** las llamadas legítimas (progreso de revelación, autosave, push, IA). Nuevo `isCrossOrigin` con pruebas.
12. **Push al cambiar de cuenta** (P1-05, migración 017): la suscripción pertenece a la sesión (cerrar sesión la borra) y se reconcilia al abrir la app si otra cuenta entró en el mismo teléfono. Desactivar avisos ya no finge éxito si el servidor falla (P1-06).
13. **E2E** ejecutable: corre contra PostgreSQL local desechable (la app exige, correctamente, PostgreSQL en producción); guardas contra hosts remotos. Selectores actualizados.
14. **CI**: suite contra PostgreSQL real, simulacro de backup/restore y E2E con Chromium. `check-release-hygiene` ya no falla tras `npm ci`.
15. `.env.example` sin secretos, restaurado y ampliado.

## 4. Decisión del propietario registrada

**Visibilidad del historial (22-oct-2026):** un integrante, activo o exintegrante, ve todo lo revelado **antes de su primer ingreso** (incluido lo importado de WhatsApp) y lo revelado **durante sus periodos** de pertenencia. Se ocultan los huecos entre salida y reingreso y todo lo posterior a salir. Quien sale antes de una revelación no accede a ese disco.

## 5. Matriz de aceptación

| Área | Estado | Evidencia | Falta |
|---|---|---|---|
| Build / typecheck / tests reproducibles | PROBADO | §2 | Ver correr el workflow en GitHub (no ejecutado aquí) |
| Migraciones en PostgreSQL real, concurrentes, idempotentes | PROBADO | `tests/pg/migrate-concurrent.pg.mts` | Aplicar en Supabase real tras backup |
| Respaldo y restauración | PROBADO (local) | `scripts/backup-restore-drill.sh` | Ensayo con Supabase real; ver §6 |
| Privacidad pre-revelación (nadie lee reseñas ajenas) | PROBADO | `reveal.test.ts`, E2E (59 respuestas inspeccionadas) | — |
| Visibilidad por intervalos / reingresos / exintegrantes | PROBADO | `visibility.test.ts` | — |
| Importador: no desrevela, no reemplaza álbum activo, idempotente bajo concurrencia | PROBADO | `import.test.ts`, `import-concurrency.test.ts` | Corpus sintético amplio y medición con modelo real |
| Filtro de WhatsApp no envía mensajes personales a la IA | PROBADO | `whatsapp-privacy.test.ts` | — |
| Corrección histórica auditada de notas | PROBADO | `rating-correction.test.ts` | Prueba visual en móvil |
| Revelación manual, pendiente al entrar, reanudable | PROBADO | E2E 33/33 | iPhone/WebKit y Android físico |
| Escala 1–10 de 0,5, sin nota por defecto | PROBADO | tests de reseñas; `ScorePicker` inicia en `null` | — |
| Cola de Oído (leases, rerun, breaker, eventos) | PROBADO con mocks | `ai-queue.test.ts` | Llamadas reales a OpenAI + web search (coste, latencia, calidad) |
| Modelo manual por función | PROBADO | `model-routing.test.ts` | Elegir IDs válidos de la cuenta (GET /v1/models) |
| Recordatorio 24 h idempotente | PROBADO con envío simulado | `remind.test.ts` | Entrega Web Push real (VAPID), Android e iPhone |
| Push al cambiar de cuenta | PROBADO | `push-account-switch.test.ts` | Prueba en teléfono |
| Compatibilidad Vercel Hobby | PROBADO (estático) | `check-vercel-hobby.mjs` | Despliegue real |
| Verificación de contenido de fuentes (hecho/hipótesis/disputa) | PARCIAL | código existente de `research.ts` | Fetch/extracción con evidencia por fuente (P1-4 del traspaso) |
| Accesibilidad TalkBack/VoiceOver, teclado, safe areas | PENDIENTE EXTERNO | E2E solo mide desbordes y objetivos táctiles | Dispositivos físicos |
| Reproducción musical según licencias | PENDIENTE EXTERNO | — | Revisión por proveedor |

## 6. Runbook de despliegue (no ejecutado aquí)

1. **Backup antes de desplegar**: `pg_dump --format=custom` con la cadena de conexión **directa** (no el pooler) y un `pg_dump` de versión ≥ a la del servidor de Supabase. Restaurar primero en una base nueva y comprobar con la misma huella de `backup-restore-drill.sh`. Supabase Free no incluye backups diarios (verificar en supabase.com/pricing).
2. **Migraciones 014–017**: son aditivas (columnas/tablas nuevas; 016 marca como completadas las revelaciones ya abiertas). La app las aplica al arrancar con lock; si prefieres aplicarlas a mano, ejecuta `DATABASE_URL=… npx tsx scripts/app-smoke-db.ts` contra staging y luego contra producción.
3. **Variables nuevas en Vercel**: `AI_MODEL_*` (IDs verificados), `AI_PRICES_JSON` (opcional), `CRON_SECRET` (obligatoria para los crons), `NEXT_PUBLIC_APP_URL`, `REMINDER_FINAL_HOURS` (vacía = solo 24 h). Ver `.env.example`.
4. **Planificador horario gratuito (opcional, recomendado)**: en GitHub → Secrets: `APP_URL` y `CRON_SECRET`. Sin ellos, el workflow no hace nada. Coste estimado: ~730 min/mes de Actions.
5. Supabase Free pausa proyectos tras ~1 semana sin actividad; el planificador horario también lo mantiene activo.

## 7. Producción (Supabase `himwiqnrrsacxcyqikfa`, PostgreSQL 17, plan Free) — 22-oct-2026

- **Estado encontrado:** solo migraciones 001–006 aplicadas; esquema idéntico al del código en 006 (huella de columnas, índices y restricciones coincide). **RLS desactivado en las 27 tablas y `anon`/`authenticated` con SELECT/INSERT** sobre `users`, `sessions`, `reviews`, etc. (aviso de nivel ERROR del linter): con la clave pública del proyecto se podían leer reseñas secretas y crear sesiones para cualquier usuario. En los logs de las últimas 24 h no hay peticiones a la API REST.
- **Hecho (con aprobación del propietario):**
  1. Copia completa en el esquema `backup_20261022` (no expuesto): 27/27 tablas idénticas por conteo y hash, 462 filas.
  2. API pública cerrada: RLS activo en todas las tablas, permisos revocados a `anon`/`authenticated` (también los permisos por defecto). La app usa el rol `postgres` (dueño, BYPASSRLS) y sigue funcionando. El linter ya no muestra errores.
  3. El código vuelve a cerrar la API tras cada migración (`LOCK_PUBLIC_API_SQL`, prueba `tests/pg/supabase-lockdown.pg.mts`).
- **Ensayo de migraciones 007–017 sobre los datos reales**, dentro de una transacción revertida a propósito (`scripts/rehearsal-sql.mts`): todas aplican sin error; ninguna fila de datos cambia; 4 periodos de membresía creados para 4 integrantes; cada integrante ve los 6 ciclos revelados; 0 tablas sin RLS ni expuestas. Producción quedó en 006.
- **Pendiente:** las migraciones se aplicarán solas al desplegar el código nuevo (con lock). Cuando todo esté estable, `DROP SCHEMA backup_20261022 CASCADE` libera el espacio (~2 MB).

## 8. Riesgos y decisiones abiertas

- **Reimportación con "corregir importadas"** puede reemplazar el *texto reconstruido* de una reseña importada (con copia por fila en `import_review_changes` y `review_revisions`). Si se quiere que ni siquiera la reconstrucción importada cambie de texto, hay que restringirlo a la nota.
- El modelo por defecto (`gpt-4o`) es un respaldo heredado; conviene fijar los IDs por función tras consultar la lista de modelos de la cuenta.
- E2E solo en Chromium; WebKit (aproximación a iPhone) no está instalado en este entorno.
- `ESTADO.md` y varios `ENTREGA_*.md` contienen requisitos antiguos (nota entera, "escuchado" obligatorio): solo valen como historial.
