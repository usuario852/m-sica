// Ejecuta la suite contra un PostgreSQL REAL (staging/CI). Nunca apunta a DATABASE_URL de la app.
import { spawnSync } from "node:child_process";
const url = process.env.PG_TEST_URL;
if (!url) { console.error("Define PG_TEST_URL (p. ej. postgres://ci:ci@127.0.0.1:5432/postgres)."); process.exit(2); }
if (process.env.DATABASE_URL && process.env.DATABASE_URL === url) { console.error("PG_TEST_URL no puede ser la base de la app."); process.exit(2); }
const run = (cmd, args) => { const r = spawnSync(cmd, args, { stdio: "inherit", env: process.env }); if (r.status !== 0) process.exit(r.status ?? 1); };
run("npx", ["tsx", "tests/pg/migrate-concurrent.pg.mts"]);
run("npx", ["tsx", "tests/pg/supabase-lockdown.pg.mts"]);
run("npx", ["vitest", "run"]);
