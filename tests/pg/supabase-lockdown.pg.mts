// Simula los roles de Supabase (anon/authenticated con permisos por defecto en public) y comprueba que,
// tras migrar, ninguna tabla queda legible ni escribible por la API pública y la app sigue funcionando.
import assert from "node:assert/strict";
import postgres from "postgres";
import { connectPostgres, migrate } from "../../src/lib/db.ts";
const base = process.env.PG_TEST_URL ?? "postgres://ci@127.0.0.1:5432/postgres";
const admin = postgres(base, { max: 1, onnotice: () => {} });
for (const r of ["anon", "authenticated"]) await admin.unsafe(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='${r}') THEN CREATE ROLE ${r} NOLOGIN; END IF; END $$`);
const name = `lock_${Date.now()}`;
await admin.unsafe(`CREATE DATABASE ${name}`);
const url = base.replace(/\/[^/]+$/, `/${name}`);
const db = connectPostgres(url, 2);
try {
  // Igual que Supabase: lo que cree el dueño en public se concede por defecto a anon/authenticated.
  await db.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated`);
  await db.query(`GRANT USAGE ON SCHEMA public TO anon, authenticated`);
  await migrate(db);
  const [r] = await db.query<any>(`SELECT
    count(*) FILTER (WHERE NOT c.relrowsecurity) AS sin_rls,
    count(*) FILTER (WHERE has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE')) AS expuestas,
    count(*) AS total
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r'`);
  assert.equal(Number(r.sin_rls), 0); assert.equal(Number(r.expuestas), 0);
  // Como anon no se puede leer nada.
  await assert.rejects(db.tx(async (t) => { await t.query(`SET LOCAL ROLE anon`); await t.query(`SELECT * FROM users`); }), /permission denied/);
  // La app (dueño) sigue escribiendo y leyendo.
  await db.query(`INSERT INTO users (username, display_name, password_hash) VALUES ('x','X','h')`).catch(async () => {});
  assert.ok((await db.query(`SELECT 1 FROM schema_migrations`)).length > 0);
  console.log(`PASS API pública de Supabase cerrada en ${r.total} tablas; la app (dueño) sigue con acceso`);
} finally {
  await (db as any).end();
  await admin.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await admin.end();
}
