> **Documentación vigente (2026-11-05):** [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md) · [`docs/ROADMAP.md`](docs/ROADMAP.md) · [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md) · [`CLAUDE.md`](CLAUDE.md). Las notas de fecha anterior de este README y de `docs/` son históricas ([índice](docs/HISTORICO.md)).

> **Actualización conservadora (2026-10-19):** revisa [el alcance, las correcciones y las pruebas pendientes](docs/MEJORAS_2026-10-19.md). La tipografía, la identidad visual, la navegación líquida y las animaciones existentes se conservan. Antes de desplegar: respaldo de PostgreSQL y ensayo de migraciones 007–009 en staging. Esta entrega NO se ha compilado completamente ni probado en móviles físicos.

# musica — club privado de escucha semanal

Un álbum por semana, reseñas secretas del grupo, una revelación narrativa («Four Perspectives») y un archivo con la memoria del grupo.
Nombre provisional (`NEXT_PUBLIC_APP_NAME`). Datos de demostración: **ficticios**.

## Probar en local (sin cuentas externas)
```bash
npm install
cp .env.example .env.local        # opcional: sin DATABASE_URL usa una base local embebida en ./.data
npx tsx scripts/seed.ts           # datos ficticios: usuarios demo_ana, demo_beto, demo_caro, demo_dani · clave demo-demo-1234
npm run build && npm start        # http://localhost:3000
npm test                          # suite Vitest (dominio, privacidad, concurrencia, presupuesto de IA)
npm run test:import-local          # regresión del parser WhatsApp con Node 22, sin red
npm run test:smoke                 # smoke tests nativos de límites HTTP y push, sin servicios
npm run check:static               # invariantes, seguridad de APIs y limpieza de entrega
./scripts/run-e2e.sh              # recorrido en navegador real con capturas en ./shots
```
Las claves **nunca** van en el chat ni en el cliente: solo variables de entorno del servidor (ver `.env.example`).

## Despliegue propuesto (a validar con tarifas vigentes)
1. **Base de datos:** proyecto en Supabase (plan gratuito) → copia la cadena de conexión del *pooler* en modo transacción a `DATABASE_URL`. Las migraciones corren solas al primer arranque.
2. **Hosting:** Vercel (Hobby) con el repositorio; define `DATABASE_URL` y `MB_USER_AGENT` (con tu correo, lo exige MusicBrainz).
3. **IA Oído (opcional):** `OPENAI_API_KEY`, `AI_MONTHLY_BUDGET_USD` y configura también un tope de gasto en el panel del proveedor. Hay código para investigación musical, resumen y lectura de reseñas; las llamadas reales requieren configurar la clave y validar costes.
4. Respaldo: el propietario descarga el JSON desde «Grupo → Respaldo» (Supabase gratis no hace copias automáticas).

## Estructura
- `src/lib/domain/*` reglas de negocio (autorización siempre aquí, en el servidor) · `src/lib/db.ts` adaptador PGlite/PostgreSQL · `src/lib/migrations.ts` esquema.
- `src/app/*` pantallas y acciones del servidor · `src/components/FourPerspectives.tsx` revelación.
- Estado real de cada requisito: [`docs/ESTADO.md`](docs/ESTADO.md). Decisiones tomadas en la sesión: [`docs/DECISIONES_SESION.md`](docs/DECISIONES_SESION.md).

## Segunda intervención: importador y portadas (19/10/2026)

Se añadió selección local de mensajes omitidos de WhatsApp, notas separadas de reseñas, reconocimiento de formatos del iPhone y subida de portadas a Supabase Storage desde móvil. Configura `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y crea el bucket público `album-covers` antes de usar la subida. No se enviaron datos reales al proveedor desde el análisis local.

Consulta `docs/PROVEEDORES_RECURSOS_2026-10-19.md` para la lista de programas, APIs, imágenes, derechos y plan de QA, y `docs/DEPLOY.md` para despliegue.

### Investigacion web de Oido (fase posterior al Wrapped)

Ver `docs/INVESTIGACION_MUSICAL_2026-10-19.md` para el sistema de fuentes, enlaces aportados, costes, limitaciones y pruebas pendientes. No requiere nuevas migraciones; usa `ai_outputs` y el esquema existente.

## Estado de la última revisión

Consulta [`docs/QA_RELEASE_STATUS.md`](docs/QA_RELEASE_STATUS.md) para distinguir el código implementado de las pruebas realmente ejecutadas y los bloqueos restantes. En esta revisión se añadió `src/lib/wrappedLayout.ts`, el test `tests/wrappedPng-layout.test.ts` y el smoke check `scripts/check-export-layout.mjs` para evitar solapamiento en exportaciones cuadradas y controlar portadas grandes.

Antes de producción, ejecutar `npm ci`, `npm run typecheck`, `npm test`, `npm run build` y el flujo E2E contra un entorno de staging. No usar los datos reales de Supabase para pruebas destructivas.


## Estabilización HTTP del importador (20/10/2026)

El endpoint de importación limita el JSON en streaming a 9,5 MB, valida `slug` y `text` y rechaza UTF-8/JSON inválido. Se añadieron tests en `tests/readJsonLimited.test.ts`, verificación estática en `scripts/check-import-route.mjs` y CI en `.github/workflows/ci.yml`. El pipeline ejecuta instalación limpia, generación de tipos de Next, typecheck, Vitest, chequeos de invariantes y build en PostgreSQL de CI. La ejecución de CI es necesaria para demostrar build y tests; en el entorno de autoría la descarga de npm falló por DNS (`EAI_AGAIN`).


### Endurecimiento API (20/10/2026)

Las solicitudes JSON de autoguardado, push, reveal-seen y acciones de Oído usan lectura acotada; los multipart de portadas tienen límite de bytes antes de parsearse. Los endpoints de Web Push se validan contra proveedores conocidos y, si falla la transacción DB después de subir una portada, el servidor intenta compensar eliminando el objeto almacenado. Estos cambios aún requieren Vitest y build completos en CI.

### Endurecimiento adicional de API (20/10/2026)

Se limita la lectura en streaming de cuerpos JSON y multipart, se acotan las peticiones de Oído/autoguardado/push, se valida la procedencia de solicitudes mutables cuando `Origin` está presente y las suscripciones Web Push se restringen a endpoints conocidos. La subida a Supabase Storage también intenta limpiar el objeto si la transacción de base de datos falla. Ver `docs/QA_RELEASE_STATUS.md` para pruebas que pasaron y limitaciones pendientes.


### Hardening y validación adicional (20/10/2026)

- Las suscripciones Web Push persistidas en versiones anteriores vuelven a validarse justo antes del envío; los endpoints inválidos o caducados se eliminan usando el endpoint y el usuario propietario en la condición SQL.
- `/api/music/album` rechaza enlaces de más de 2.048 caracteres e IDs de álbum que no sean de 1–15 dígitos antes de consultar proveedores.
- `/api/music/covers` controla fallos del proveedor con un 502 y `Cache-Control: private, no-store`.
- Última validación local: `npm run test:import-local`, `npm run test:smoke` y `npm run check:static` pasan; los chequeos estáticos ahora incluyen 17 controles de endurecimiento API. Helpers HTTP, push y Wrapped compilados aisladamente con `tsc --strict`.
- La suite Vitest completa, el typecheck completo, `next build`, E2E y staging no están aprobados: la instalación completa de npm sigue bloqueada por DNS `EAI_AGAIN`.

### Navegación segura desde notificaciones (20/10/2026)

El service worker valida el destino de un push antes de abrirlo: navegación restringida al mismo origen y retorno a la página inicial para URL no válidas. `npm run test:smoke` incluye pruebas del helper real extraído de `public/sw.js`, además de los casos HTTP y push existentes. La compilación global sigue pendiente hasta ejecutar CI con `npm ci` exitoso.

## Pruebas E2E locales (destructivas solo sobre datos ficticios)

El recorrido Playwright reinicia una base PGlite dedicada y crea un club ficticio. Para evitar que se ejecute por accidente contra datos locales o Supabase:

```bash
MUSICA_ALLOW_E2E_RESET=1 npm run e2e
```

El script rechaza cualquier ejecución si `DATABASE_URL` está configurada y utiliza exclusivamente `.data/e2e-pglite`. No cambies ese guard para apuntarlo a Supabase. Las pruebas E2E requieren dependencias instaladas, Chromium y un entorno local de desarrollo.


## Nota de estabilización E2E (20/10/2026)

El script `scripts/run-e2e.sh` requiere `MUSICA_ALLOW_E2E_RESET=1`, rechaza cualquier `DATABASE_URL`, utiliza exclusivamente `.data/e2e-pglite` y se niega a continuar si el puerto `3100` ya está ocupado. Ya no mata procesos Next.js arbitrarios: solo finaliza el proceso que él mismo inicia mediante `trap`.

Comprobaciones locales sin dependencias externas:

- `node scripts/check-e2e-safety.mjs` verifica que no se borren bases ajenas, que un puerto ocupado se rechace y que la limpieza solo afecte al proceso propio.
- `node --experimental-strip-types tests/runtime-smoke.mjs` prueba límites HTTP, allowlist de push y rutas same-origin en notificaciones.
- `node --experimental-strip-types tests/import-realistic-local.mjs` verifica parsing sintético de exportaciones de WhatsApp/iPhone.

Siguen siendo obligatorias antes de producción: `npm ci`, `npx next typegen`, `npm run typecheck`, `npm test`, `npm run build`, E2E con navegador y pruebas con Supabase de staging y dispositivos reales.


### Límite provisional de integrantes (20/10/2026)

La aprobación de solicitudes está serializada por grupo y aplica `MAX_ACTIVE_GROUP_MEMBERS = 15` dentro de la transacción. Esto evita superar el máximo con aprobaciones concurrentes. Es una decisión provisional; confirmar si el producto debe mantener el límite de 15 o admitir grupos sin límite fijo.
