# musica — club privado de escucha semanal

Un álbum por semana, cuatro reseñas secretas, una revelación narrativa («Four Perspectives») y un archivo con la memoria del grupo.
Nombre provisional (`NEXT_PUBLIC_APP_NAME`). Datos de demostración: **ficticios**.

## Probar en local (sin cuentas externas)
```bash
npm install
cp .env.example .env.local        # opcional: sin DATABASE_URL usa una base local embebida en ./.data
npx tsx scripts/seed.ts           # datos ficticios: usuarios demo_ana, demo_beto, demo_caro, demo_dani · clave demo-demo-1234
npm run build && npm start        # http://localhost:3000
npm test                          # 41 pruebas (dominio, privacidad, concurrencia, presupuesto de IA)
./scripts/run-e2e.sh              # recorrido en navegador real con capturas en ./shots
```
Las claves **nunca** van en el chat ni en el cliente: solo variables de entorno del servidor (ver `.env.example`).

## Despliegue propuesto (a validar con tarifas vigentes)
1. **Base de datos:** proyecto en Supabase (plan gratuito) → copia la cadena de conexión del *pooler* en modo transacción a `DATABASE_URL`. Las migraciones corren solas al primer arranque.
2. **Hosting:** Vercel (Hobby) con el repositorio; define `DATABASE_URL` y `MB_USER_AGENT` (con tu correo, lo exige MusicBrainz).
3. **IA (opcional, aún sin funciones):** `OPENAI_API_KEY`, `AI_MONTHLY_BUDGET_USD`, y configura también un tope de gasto en el panel del proveedor.
4. Respaldo: el propietario descarga el JSON desde «Grupo → Respaldo» (Supabase gratis no hace copias automáticas).

## Estructura
- `src/lib/domain/*` reglas de negocio (autorización siempre aquí, en el servidor) · `src/lib/db.ts` adaptador PGlite/PostgreSQL · `src/lib/migrations.ts` esquema.
- `src/app/*` pantallas y acciones del servidor · `src/components/FourPerspectives.tsx` revelación.
- Estado real de cada requisito: [`docs/ESTADO.md`](docs/ESTADO.md). Decisiones tomadas en la sesión: [`docs/DECISIONES_SESION.md`](docs/DECISIONES_SESION.md).
