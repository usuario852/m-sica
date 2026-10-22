// Requiere PostgreSQL real: PG_TEST_URL=postgres://ci@127.0.0.1:5432/postgres
import assert from "node:assert/strict";
import postgres from "postgres";
import { connectPostgres, migrate } from "../../src/lib/db.ts";
import { MIGRATIONS } from "../../src/lib/migrations.ts";
const base = process.env.PG_TEST_URL ?? "postgres://ci@127.0.0.1:5432/postgres";
const admin = postgres(base, { max: 1, onnotice: () => {} });
const name = `mig_${Date.now()}`;
await admin.unsafe(`CREATE DATABASE ${name}`);
const url = base.replace(/\/[^/]+$/, `/${name}`);
try {
  const dbs = Array.from({ length: 4 }, () => connectPostgres(url));
  const results = await Promise.allSettled(dbs.map((d) => migrate(d)));
  const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
  for (const f of failed) console.error("migrate falló:", String(f.reason?.message ?? f.reason).slice(0, 200));
  assert.equal(failed.length, 0, "migraciones concurrentes deben ser seguras");
  const rows = await dbs[0].query<{ id: string }>(`SELECT id FROM schema_migrations ORDER BY id`);
  assert.deepEqual(rows.map((r) => r.id), MIGRATIONS.map((m) => m.id).sort());
  await migrate(dbs[0]); // idempotente
  console.log(`PASS ${MIGRATIONS.length} migraciones en PostgreSQL real, 4 instancias concurrentes, idempotente`);
  await Promise.all(dbs.map((d: any) => d.end?.()));
} finally {
  await admin.unsafe(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await admin.end();
}
