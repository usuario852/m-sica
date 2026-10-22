// Arranca la capa de datos de la app sobre DATABASE_URL (migraciones incluidas) y cuenta reseñas.
import { getDb } from "../src/lib/db";
getDb().then(async (db) => { const r = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM reviews"); console.log("app OK, reseñas:", r[0].n); process.exit(0); })
  .catch((e) => { console.error(e); process.exit(1); });
