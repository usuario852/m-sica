> **Superado:** el estado vigente y verificado está en `docs/ESTADO_VERIFICADO_2026-10-22.md`.

# Música — Matriz de avance y liberación

Actualizado: 2026-10-20. Este documento distingue código presente, verificaciones ejecutadas y requisitos que todavía necesitan servicios o dispositivos externos.

## Estado actual por área

| Área | Estado de código | Verificación disponible | Falta para cerrar |
|---|---|---|---|
| Cuenta, sesión y pertenencia a grupos | Implementado en servidor | tests de dominio y chequeos estáticos; revisar con PostgreSQL real | prueba de integración de permisos entre dos clubes |
| Ciclo, reseñas privadas y revelación | Implementado | pruebas de dominio existentes y chequeos estáticos | concurrencia real sobre PostgreSQL y recorrido E2E |
| Reseñas tardías y reevaluaciones | Separadas de la reseña histórica | chequeos de invariantes del servidor | prueba de regresión con datos reales de staging |
| Reasignación/importación administrativa | Implementada con bloqueo de ciclo, revisión y caché invalidada | 7 chequeos estáticos específicos | transacciones de concurrencia reales |
| Importador WhatsApp | Implementado con previsualización/mapeo y lectura HTTP limitada en streaming (9,5 MB) | parser y prueba manual del lector acotado; 7 chequeos estáticos de ruta | `npm test`, prueba de reimportar con archivo representativo y recuperación/undo |
| Fichas e investigación Oído | Código de búsqueda, caché y fuentes | tests de fuente/investigación incluidos | llamada real tras añadir clave, calidad con artistas independientes y presupuesto observado |
| Entre líneas / trayectorias / afinidades | Componentes y lógica implementados | suites unitarias incluidas | ejecutar Vitest y verificar con datos variados de clubes de 1–15 integrantes |
| Wrapped anual y personal | Componentes y lógica implementados | tests existentes y verificaciones estáticas | comprobar todos los estados reales de datos y lector de pantalla |
| Exportación de tarjetas PNG | Canvas 9:16 y 1:1, carga segura de portada, fallback, recorte de texto | script estático de layout; prueba unitaria nueva añadida | ejecutar Vitest, renderizar capturas en Chrome Android y Safari iOS |
| Push y recordatorios | Código parcial / depende de cron y VAPID | inspección de código | configurar secretos/cron y comprobar entrega en dispositivos reales |
| Reproducción musical | Integración parcial por enlaces/proveedor | no hay prueba completa en este entorno | confirmar contratos del proveedor, reproducción permitida y recorrido móvil |
| Supabase / despliegue | Variables de entorno y conexión PostgreSQL preparadas | no hay acceso a proyecto real en esta sesión | staging, migraciones, backup/restore, dominio HTTPS y prueba E2E |
| RLS/defensa de base de datos | la autorización principal es del servidor | no probada en el proyecto Supabase real | revisar modelo de acceso y evaluar políticas adicionales compatibles con conexión server-side |
| Rendimiento / accesibilidad | algunas medidas implementadas | análisis estático, no device-level | Lighthouse, baja gama Android, reduce-motion, VoiceOver/TalkBack y 3G simulado |

## Pruebas ejecutadas en esta entrega

- `node scripts/check-invariants.mjs`: 4 comprobaciones estáticas.
- `node scripts/check-integrity.mjs`: 8 comprobaciones estáticas.
- `node scripts/check-admin-integrity.mjs`: 7 comprobaciones estáticas.
- `node scripts/check-export-layout.mjs`: 3 smoke checks estáticos sobre formato, fallback y márgenes.

Total: 22 comprobaciones estáticas en los scripts citados. No equivalen a 22 pruebas end-to-end ni prueban el comportamiento de PostgreSQL.

- TypeScript global 5.8.3 aislado: `wrappedCard.ts`, `wrappedLayout.ts`, `wrappedPng.ts` compilaron con `--strict` y tipos DOM: PASS.
- Pruebas de runtime sin navegador real sobre `wrapCanvasText` y geometría de ambos formatos: PASS (títulos largos sin espacios, texto vacío, normalización de whitespace, margen inferior).
- TypeScript `transpileModule`: 147 archivos `.ts/.tsx` de `src`, `tests` y `scripts`, 0 diagnósticos sintácticos.
- Integridad del ZIP generado: PASS.


Se añadió `tests/wrappedPng-layout.test.ts` para Vitest, pero no se pudo ejecutar: `npm ci` quedó incompleto por la descarga inaccesible de dependencias y dejó un `node_modules` parcial. `npm run typecheck` falló por tipos ausentes debido a esa instalación incompleta. No se declara compilación de Next.js exitosa.

## Exportación PNG: límites conocidos

- Tamaños: 1080×1920 y 1080×1080.
- La composición cuadrada se ajustó para títulos de dos líneas y detalles acotados antes del pie.
- Títulos sin espacios se parten carácter por carácter y se limitan con elipsis.
- Se evita cargar imágenes que superen 20 megapíxeles; se desactiva el envío del `Referer` y se intenta usar CORS anónimo.
- Si el proveedor bloquea CORS o falla la descarga, se dibuja un fallback de vinilo.
- La tipografía usa Schibsted Grotesk si el navegador terminó de cargarla; una tarjeta guardada no puede garantizar que se incruste el archivo de fuente en el PNG.

## Estimación de avance (orientativa)

- Funcionalidad escrita respecto al alcance acordado: ~70% (estimación).
- Funcionalidad verificada con pruebas automatizadas reproducibles: ~61% (estimación; incluye smoke/regresión y análisis sintáctico, no prueba end-to-end de todos los flujos).
- Preparación demostrada para producción: ~30%.

Los números son estimaciones por área, no conteo de líneas ni certificado. No se incrementa el avance de producción hasta lograr build, Vitest, E2E, staging Supabase y pruebas reales Android/iPhone.

## Bloqueos externos

1. Dependencias de npm: no se pudo completar `npm ci` en el entorno actual.
2. Supabase real: falta conexión autorizada al proyecto de staging; no se tocará producción.
3. Proveedores/IA: las llamadas reales precisan las llaves configuradas por el propietario en variables de entorno.
4. Hardware: Android e iPhone reales requeridos para instalación PWA, push, gestos, exportación y accesibilidad.

## Orden recomendado para cerrar

1. Conseguir entorno reproducible con `npm ci`, `npm run typecheck`, `npm test` y `npm run build`.
2. Resolver todos los fallos de test/build, no ocultarlos.
3. Probar transacciones y aislamiento entre grupos en staging.
4. E2E del flujo completo (crear grupo → ciclo → reseñas → excepción → revelación → archivo → importación).
5. Verificar exportación PNG en Chrome Android y Safari iOS.
6. Verificar Push, cron, budget de IA y proveedores reales.
7. Restauración de backup y despliegue controlado.


## Adición de estabilización (20/10/2026)

- El endpoint `/api/import` lee el JSON mediante `readJsonLimited`, con límite HTTP de 9,5 MB antes de procesarlo en memoria y límite lógico de 3.000.000 caracteres en `text`.
- Se valida que `slug` tenga formato y longitud aceptables y que `text` sea una cadena antes de crear el borrador.
- Se añadieron 4 pruebas Vitest en `tests/readJsonLimited.test.ts` y el script `scripts/check-import-route.mjs` (7 checks estáticos).
- Se añadió `.github/workflows/ci.yml` para Node 22 + PostgreSQL 16: `npm ci`, `next typegen`, typecheck, Vitest, verificadores estáticos y build.
- Verificación local del helper: 4/4 smoke checks ejecutados directamente pasaron.
- La ejecución completa de CI/Vitest/build aún no ocurrió: `npm ci` falló repetidamente por `EAI_AGAIN` al resolver `registry.npmjs.org`.


## Estabilización adicional de APIs (2026-10-20)

- `/api/music/cover-upload` ahora lee multipart mediante `readRequestBytesLimited` (5 MB + margen de boundary), en streaming antes de parsear `FormData`. Si Storage acepta el objeto pero falla la transacción DB, intenta borrar el objeto huérfano.
- `readJsonLimited` comparte el lector de bytes acotado; autosave, reveal-seen, alta/baja de push y endpoints de polish/quote tienen topes JSON específicos.
- `pushEndpoint.ts` permite solo endpoints Web Push conocidos y rutas compatibles para FCM, Mozilla, Apple y Windows, evitando aceptar destinos HTTPS arbitrarios.
- Los endpoints de polish/quote y POST/DELETE push rechazan `Origin` ajeno cuando el navegador lo incluye.
- Añadidos tests Vitest para la allowlist y para leer cuerpos multipart acotados.
- Ejecutados los scripts estáticos locales y una prueba de runtime del validador de endpoints (11 casos); el build integral y Vitest siguen bloqueados hasta instalar dependencias (`EAI_AGAIN` en npm).

## Endurecimiento adicional de API (2026-10-20, última pasada)

- Nuevo `readRequestBytesLimited`: comparte el límite de bytes para JSON y multipart, y valida `maxBytes` antes de leer.
- La subida de portadas no llama a `req.formData()` hasta haber leído como máximo 5 MB + 70 KB; elimina headers de transporte al recrear la solicitud parseable.
- Si una portada se sube a Storage pero falla el `UPDATE`/auditoría en PostgreSQL, intenta borrar el objeto subido para no dejar basura permanente.
- Endpoints de Oído `/polish` y `/quote`, autoguardado, push POST/DELETE y reveal-seen tienen límites JSON concretos; acciones mutables/IA rechazan `Origin` ajeno cuando la cabecera está presente.
- `saveSub` solo acepta endpoints HTTPS de proveedores Web Push permitidos con patrones de ruta específicos para FCM y Mozilla y controles de host/path para Apple y Windows.
- Añadidos `tests/pushEndpoint.test.ts` y dos casos de `readRequestBytesLimited` para multipart.
- Verificaciones ejecutadas: 41 checks estáticos en 6 scripts; 17 casos aislados de runtime (lector de cuerpo y allowlist Push); compilación estricta independiente de los dos helpers compartidos; 151 archivos TS/TSX transpilados sintácticamente con cero diagnósticos.
- `npm ci` volvió a fallar con `EAI_AGAIN` hacia `registry.npmjs.org` y un error interno `Exit handler never called`. Vitest, typecheck completo y Next build siguen sin poder ejecutarse; CI remoto es quien debe completar esas tareas.

### Medición actualizada tras endurecimiento de API (20/10/2026)

- Funcionalidad escrita estimada: ~70% del alcance acordado.
- Validación automatizada reproducible: ~56% (incluye 51 checks estáticos, 11 assertions de runtime smoke, regresión sintética del parser y typecheck estricto aislado; Vitest global no ejecutado).
- Preparación demostrada para producción: ~30% (build, Supabase staging, E2E y pruebas físicas permanecen bloqueados/pendientes).

No aumentar el indicador de producción hasta tener CI completa en verde y E2E contra staging.

## Regresión del parser y higiene de entrega (2026-10-20)

- Se añadió `npm run test:import-local`, ejecuta con Node 22 el parser sobre un fixture sintético que emula exportación de iPhone y verifica enlaces, mensajes multi-línea y notas con medios puntos, sin red ni chat privado real.
- CI ejecuta esa regresión además de Vitest y build.
- `check:static` incluye `check-release-hygiene.mjs`: detecta aplicaciones anidadas, `node_modules`, archivos `.env` reales y archivos esenciales ausentes.
- Estas comprobaciones son reproducibles localmente y no requieren las llaves de APIs.
- Se añadió `npm run test:smoke`, una batería nativa sin dependencias externas para lector JSON/multipart y validación de endpoints Web Push; CI la ejecuta junto con la regresión local del parser.


## Validación adicional reproducible (2026-10-20, pasada siguiente)

- `npm run test:import-local`: ejecutado directamente con `node --experimental-strip-types`; PASS. Fixture sintético que imita exportación de WhatsApp de iPhone; no accede a red ni usa mensajes reales.
- `npm run test:smoke`: ejecutado directamente con Node; PASS, 11 assertions para JSON Unicode válido, límite real de bytes, JSON malformado, multipart y endpoints de push permitidos/rechazados.
- `npm run check:static`: PASS. Incluye invariantes, integridad, operaciones administrativas, exportación, límites de importación, endurecimiento de APIs e higiene del paquete.
- TypeScript `transpileModule`: 151 archivos `.ts/.tsx` de `src`, `tests` y `scripts`, cero diagnósticos sintácticos.
- Se añadieron `test:import-local` y `test:smoke` a los scripts y a GitHub Actions para ejecutar estas regresiones fuera del entorno de autoría.
- Advertencias honestas: estos smoke tests no reemplazan Vitest, `tsc --noEmit`, `next build`, E2E ni las pruebas contra Supabase de staging. Esos pasos siguen pendientes por el fallo DNS del registro npm y falta de credenciales/dispositivos reales.


## Defence-in-depth follow-up (2026-10-20)

- Revalidate every stored Web Push endpoint immediately before sending, not only when subscribing. This prevents legacy database rows written by older versions from bypassing the current endpoint allowlist.
- Invalid legacy subscriptions are deleted with both endpoint and owning user in the predicate; expired subscriptions (404/410) are also removed with the same ownership predicate.
- Added static release checks for validation before send and owner-scoped deletion.
- Requires the smoke/static scripts and eventual PostgreSQL integration tests to be rerun; no actual push provider was contacted.


## External music lookup hardening (2026-10-20)

- Album-link lookup rejects URLs longer than 2,048 characters before calling Odesli or creating a provider cache key. Deezer album IDs are rejected as 400 before the provider call unless they are 1–15 digits.
- Cover candidate lookup now returns a controlled 502 on provider failure and sets `Cache-Control: private, no-store`, avoiding uncaught provider errors and shared caching of group-scoped responses.
- Static API hardening checks cover these cases. Provider availability and browser integration remain untested without full dependencies/network access.


## Revisión adicional de endpoints musicales y push (2026-10-20)

- `sendTo` vuelve a validar cada endpoint push leído de la base de datos antes de llamar a `web-push`, para neutralizar filas heredadas de versiones anteriores al allowlist. Los registros inválidos se borran limitando la operación al `user_id` actual.
- `/api/music/album` limita enlaces pegados a 2.048 caracteres y valida el ID de Deezer (1–15 dígitos) antes de llamar proveedores.
- `/api/music/covers` devuelve error 502 controlado y `Cache-Control: private, no-store` si no está disponible la fuente de carátulas.
- Ejecutado en esta pasada: parser de WhatsApp con Node 22 (PASS), runtime smoke (11 assertions, PASS), `check:static` (incluidos 17 checks de API, PASS) y TypeScript estricto aislado para `readJsonLimited`, `pushEndpoint`, `wrappedLayout`, `wrappedCard` y `wrappedPng` (PASS).
- No se pudo demostrar el build completo: no se instaló `node_modules` por bloqueo DNS del registro npm. No hay pruebas reales contra Supabase, proveedor Push, Deezer/Odesli ni dispositivos físicos en esta sesión.

## Navegación segura desde notificaciones (20/10/2026, continuación)

- El service worker valida la URL incluida en el payload de una notificación antes de navegar. Solo acepta destinos cuyo origen sea el de la PWA y reduce la URL a ruta, query y hash locales; enlaces externos, `javascript:`, protocol-relative y valores demasiado largos vuelven a `/`.
- `tests/runtime-smoke.mjs` evalúa la función real de `public/sw.js` en un contexto aislado con un origen de prueba.
- Verificación ejecutada en esta continuación: `npm run test:smoke` PASS (17 assertions), `npm run test:import-local` PASS y `npm run check:static` PASS (incluye 18 checks de endurecimiento API).
- No se obtuvo certificación de `next build`, Vitest global ni E2E: en esta sesión no está instalado `vitest` en el `node_modules` incompleto y la conectividad al registro npm ha fallado en intentos previos. No se validó el servicio Push real ni hardware físico.

## Navegación desde push restringida al origen (20/10/2026, última pasada)

- `public/sw.js` ahora valida `data.url` antes de abrir la notificación. Solo conserva ruta, query y fragmento cuando el origen coincide con el origen de la PWA; URL externas, protocol-relative, esquemas no HTTP(S) y entradas excesivas vuelven a `/`.
- `tests/runtime-smoke.mjs` ejecuta la función real extraída del service worker en un contexto aislado y cubre seis casos nuevos de navegación.
- Última ejecución local: `npm run test:smoke` PASS (17 assertions); `npm run test:import-local` PASS; `npm run check:static` PASS (52 checks combinados: invariantes, integridad, administración, exportación, límites de importación, hardening de APIs e higiene de liberación); transpile sintáctico global PASS (151 archivos TS/TSX, cero diagnósticos).
- `npm test` no se pudo ejecutar porque `vitest` no está instalado en el directorio de trabajo. `npm ci`, `tsc --noEmit`, `next build`, E2E y pruebas de dispositivos/staging siguen pendientes. Esta entrega no se declara lista para producción.


## Revisión de seguridad del corredor E2E (20/10/2026, actualización)

- Eliminado el `pgrep`/`kill` global que podía finalizar cualquier `next-server` del usuario. El corredor ahora falla si 3100 está ocupado, arranca el servidor que le pertenece y lo limpia con `trap` al salir.
- `scripts/check-e2e-safety.mjs` ahora prueba dinámicamente que un puerto ocupado se rechace antes de reiniciar datos; también verifica opt-in, rechazo de `DATABASE_URL`, carpeta dedicada y ausencia de terminación de procesos arbitrarios.
- Ejecutados: todos los verificadores estáticos individuales, smoke HTTP/push (17 aserciones), parser sintético de iPhone y el test de seguridad E2E. PASS.
- No ejecutados: `npm test`, `tsc --noEmit`, `next build`, Playwright E2E completo, pruebas reales de Supabase y pruebas físicas de dispositivos. Dependencias completas siguen sin instalarse por fallo de red previo.


## Excepciones concurrentes e idempotencia (20/10/2026, última pasada)

- `grantException` y `revokeException` ahora bloquean el ciclo (`FOR UPDATE`) y verifican rol/estado dentro de la transacción, serializando los cambios frente a entrega y revelación.
- Repetir una concesión con el mismo motivo es no-op aunque el integrante ya haya entregado; cambiar el motivo actualiza y audita sin volver a notificar.
- Revocar una excepción ausente es no-op sin auditoría ficticia.
- Añadidas tres pruebas Vitest: concesión idempotente, actualización/revocación idempotente y concurrencia concesión/revocación con revelación.
- Ejecutado en esta pasada: `npm run check:static` (incluye 12 comprobaciones administrativas), `npm run test:smoke` (17 aserciones), `npm run test:import-local` y transpile sintáctico global. Todos pasan.
- Las nuevas pruebas Vitest están añadidas pero no se declaran ejecutadas; la instalación de dependencias no está completa en este entorno. No se ejecutaron `npm test`, `npm run typecheck`, `npm run build`, E2E de navegador ni pruebas con Supabase real.

## Exportación CSV / seguridad de hojas de cálculo (2026-10-20)

- Corrige la interpretación ambigua de reseñas tardías en exportaciones CSV: se incluyen identificadas explícitamente como `Tardía (fuera del promedio original)` y nunca integran media/votos históricos.
- Añade protección frente a formula injection en campos de texto exportados, incluidos títulos, artista, usuario, tema favorito y reseña.
- Prueba nativa de CSV y chequeos estáticos añadidos a scripts y CI. Las pruebas Vitest correspondientes están en el suite, pendiente de ejecución global por el bloqueo de instalación.

## Exportación CSV histórica segura (2026-10-20)

- La exportación CSV ahora usa `csvCell`: las celdas de texto se entrecomillan y se neutralizan valores potencialmente ejecutables como fórmulas en Excel/Sheets (`=`, `+`, `-`, `@`, incluso tras espacios/BOM).
- Nueva columna `Tipo de reseña` distingue `Original` de `Tardía (fuera del promedio original)`. Promedios y votos siguen excluyendo `late=true`.
- Añadidas pruebas Vitest `tests/csv.test.ts` y regresión nativa `npm run test:csv-local`, registrada en CI y `check:static`.
- Validación ejecutada: CSV local 7/7; verificadores estáticos del proyecto PASS; smoke HTTP/push 17 aserciones PASS; importador iPhone sintético PASS; TypeScript estricto del helper CSV PASS; transpilación sintáctica global 153 archivos, cero diagnósticos.
- Sigue pendiente `npm test` completo, `npm run typecheck`, `npm run build`, E2E con navegador, staging de Supabase y pruebas en dispositivos. `npm ci` sigue bloqueado por `EAI_AGAIN` en npm.

Medición posterior a exportación CSV segura (2026-10-20): funcionalidad escrita ~70%; validación automatizada reproducible ~62%; preparación demostrada para producción ~30%. Se eleva únicamente la validación por contar con una regresión nativa adicional (7 aserciones) y 4 chequeos estructurales adicionales. No cambia la preparación para producción porque siguen pendientes instalación limpia, Vitest global, typecheck/build, E2E completo, staging y pruebas móviles.


## Actualización 2026-10-20 — recuperación idempotente de revelación

- `revealCycle` ahora llama siempre a `ensureOpenCycle` después de la transacción, incluso al repetir una revelación ya registrada. Si el proceso se interrumpió después del commit de `revealed` y antes de crear el siguiente ciclo, un reintento repara el estado sin duplicar `reveal_events` ni notificaciones de revelación.
- Añadida prueba Vitest en `tests/reveal.test.ts` que simula la ausencia del siguiente ciclo y verifica que el reintento lo recrea.
- Añadido verificador estático que exige que esta regresión siga presente.
- Verificaciones locales ejecutadas después del cambio: `npm run check:static`, `npm run test:import-local`, `npm run test:smoke`, `npm run test:csv-local`. Resultado: todas pasan.
- Vitest completo, `npm run typecheck`, `next build` y prueba PGlite de esa nueva regresión continúan pendientes: Vitest/Next/TypeScript de proyecto no están instalados debido a fallo de acceso al registro de npm. No afirmar build aprobado.


## Recuperación tras revelar + límite de miembros (20/10/2026, última pasada)

- `revealCycle` ahora garantiza el siguiente ciclo también al repetir una revelación ya completada. Esto repara el hueco posible si el proceso se interrumpió entre el commit de revelación y la creación del siguiente ciclo. Se añadió regresión Vitest en `tests/reveal.test.ts` y comprobación estática de que esa regresión permanezca presente.
- Las aprobaciones de nuevos miembros ahora bloquean la fila del grupo y vuelven a comprobar la autorización del propietario dentro de la transacción. Se aplica `MAX_ACTIVE_GROUP_MEMBERS = 15` dentro de la misma transacción para impedir que aprobaciones concurrentes superen el límite. Se añadió prueba Vitest en `tests/auth.test.ts`.
- Ejecutado después de los cambios: `npm run check:static` (pasa, 15 comprobaciones administrativas y las verificaciones restantes), `npm run test:import-local` (pasa), `npm run test:smoke` (17 assertions, pasa), `npm run test:csv-local` (7/7, pasa). Transpilación sintáctica global de TypeScript/TSX: pendiente de repetir para esta entrega.
- No ejecutado: Vitest completo, `npm run typecheck`, `next build`, E2E Chromium y staging Supabase. Dependencias completas no están instaladas; intentos de instalación han superado el timeout o fallado al alcanzar npm. No modificar producción hasta probar con staging.

## Evaluación semántica sintética (20-10-2026)

12/12 fixtures locales aprobados tras corregir 2 fallos observados en la línea base (10/12). No son pruebas de OpenAI ni integración. Véase `docs/ENTREGA_EVALUACION_SEMANTICA_2026-10-20.md`.
