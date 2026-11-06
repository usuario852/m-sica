# Instrucciones permanentes para desarrollar Música

Lee primero `docs/PRODUCT_SPEC.md` (qué se construye), `docs/ROADMAP.md` (qué sigue) y `docs/RELEASE_CHECKLIST.md` (cuándo se puede liberar). Todo lo demás en `docs/` es histórico: ver `docs/HISTORICO.md`.

## Reglas obligatorias
1. Trabaja sobre la versión más reciente de `origin/main`, no sobre documentación antigua.
2. Nunca hagas commits directos a `main`. Una rama por cambio (`fix/…`, `feat/…`, `docs/…`, `chore/…`).
3. No fusiones PR ni publiques en producción sin aprobación explícita del propietario.
4. No ejecutes migraciones ni pruebas destructivas contra la base de producción. Solo consultas `SELECT` de diagnóstico, y solo cuando hagan falta.
5. No modifiques ni borres datos reales.
6. No expongas credenciales, cadenas de conexión, tokens ni conversaciones privadas en respuestas, commits, PR o logs. No descifres variables de entorno.
7. No cambies la identidad visual (tipografías, colores, logos, animaciones, navegación). Solo correcciones aprobadas.
8. No cambies de framework ni de proveedor (Next.js, Vercel, Supabase, OpenAI) sin una justificación técnica importante y aprobada.
9. No implementes funcionalidades no aprobadas. Las decisiones abiertas de `PRODUCT_SPEC.md` no se asumen.
10. No afirmes haber ejecutado pruebas o verificado servicios sin haberlo hecho. Separa siempre lo verificado de lo no verificado.

## Pila
- Next.js 16 (App Router, server actions) + React 19 + TypeScript. Esta versión de Next difiere de versiones anteriores: consulta `node_modules/next/dist/docs/` (ver `AGENTS.md`).
- PostgreSQL vía `postgres.js` (Supabase) en producción; PGlite solo en desarrollo y pruebas.
- Migraciones en `src/lib/migrations.ts` (ids `NNN_nombre`, solo se añaden al final, nunca se editan las ya aplicadas). `src/lib/db.ts` las ejecuta al inicializar y después re-bloquea la API pública (`LOCK_PUBLIC_API_SQL`).
- Reglas de negocio y autorización en `src/lib/domain/*`, siempre en el servidor.
- IA en `src/lib/ai/*`; presupuesto en `src/lib/ai/budget.ts`. Las salidas se cachean en `ai_outputs`.
- Crons diarios en `vercel.json` y pinger horario en `.github/workflows/scheduler.yml`.

## Comandos de verificación
```bash
npx tsc --noEmit -p .
npm test                 # Vitest sobre PGlite
npm run check:static     # invariantes y seguridad
MUSICA_ALLOW_E2E_RESET=1 bash scripts/run-e2e.sh   # E2E en base local desechable
```
La CI (`.github/workflows/ci.yml`) repite esto sobre PostgreSQL 17 (igual que producción) en cada push y PR.

## Proceso de un cambio
1. Rama desde `origin/main` → 2. Cambio pequeño con prueba específica → 3. Verificación local → 4. Push y CI → 5. Preview con base aislada → 6. PR con riesgos, evidencia y resultados (plantilla en `.github/pull_request_template.md`) → 7. Esperar aprobación.

## Advertencia vigente
Mientras Preview y producción compartan `DATABASE_URL` en Vercel (ver `docs/ROADMAP.md` 0.2–0.3), **no abras ni uses Previews que incluyan migraciones nuevas**. Las ramas `docs/*` no generan despliegue (`vercel.json`).
