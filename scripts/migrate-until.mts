// Aplica migraciones SOLO hasta un id (para reproducir el estado de producción en staging).
import { connectPostgres } from "../src/lib/db.ts";
import { MIGRATIONS } from "../src/lib/migrations.ts";
const [url, until] = [process.env.STAGING_URL!, process.argv[2]];
const db = connectPostgres(url, 1);
await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
for (const m of MIGRATIONS) {
  await db.tx(async (t) => { for (const s of m.sql.split(/;\s*\n--\s*split\s*\n/)) if (s.trim()) await t.query(s); await t.query(`INSERT INTO schema_migrations (id) VALUES ($1)`, [m.id]); });
  if (m.id === until) break;
}
await db.end();
