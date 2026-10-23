import fs from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";
import { MIGRATIONS } from "./migrations";

export type Row = Record<string, any>;

/** Interfaz mínima de base de datos. Misma API sobre PGlite (local/tests) y PostgreSQL (producción). */
export interface Db {
  query<T extends Row = Row>(text: string, params?: unknown[]): Promise<T[]>;
  tx<T>(fn: (t: Db) => Promise<T>): Promise<T>;
}

function fromPglite(pg: PGlite): Db {
  const wrap = (q: { query: PGlite["query"] }, inTx: boolean): Db => ({
    async query<T extends Row>(text: string, params: unknown[] = []) {
      const r = await q.query<T>(text, params as any[]);
      return r.rows as T[];
    },
    async tx<T>(fn: (t: Db) => Promise<T>) {
      if (inTx) return fn(wrap(q, true));
      return pg.transaction(async (t) => fn(wrap(t as any, true)));
    },
  });
  return wrap(pg as any, false);
}

function fromPostgres(sql: postgres.Sql): Db {
  const wrap = (q: postgres.Sql | postgres.TransactionSql, inTx: boolean): Db => ({
    async query<T extends Row>(text: string, params: unknown[] = []) {
      const rows = await (q as postgres.Sql).unsafe(text, params as any[]);
      return rows as unknown as T[];
    },
    async tx<T>(fn: (t: Db) => Promise<T>) {
      if (inTx) return fn(wrap(q, true));
      return (sql.begin(async (t) => fn(wrap(t, true))) as unknown) as Promise<T>;
    },
  });
  return wrap(sql, false);
}

/**
 * Aplica migraciones pendientes. Seguro con varias instancias arrancando a la vez (cold starts de Vercel):
 * cada migración toma un lock asesor TRANSACCIONAL (válido también con el pooler de Supabase en modo
 * transacción, donde un lock de sesión no sirve) y vuelve a comprobar si otra instancia ya la aplicó.
 */
/**
 * Supabase expone el esquema public por su API REST a los roles anon/authenticated. La app NO usa esa API
 * (se conecta como el dueño de las tablas), así que se cierra por completo: RLS activo sin políticas y sin permisos.
 * Se ejecuta tras aplicar migraciones para que ninguna tabla nueva quede expuesta. Sin esos roles (PGlite, CI) es inocuo.
 */
export const LOCK_PUBLIC_API_SQL = `DO $lock$
DECLARE t text; r text;
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND c.relkind='r' AND NOT c.relrowsecurity LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', r);
    END IF;
  END LOOP;
END $lock$`;

export async function migrate(db: Db) {
  let applied = 0;
  await db.tx(async (t) => {
    await t.query(`SELECT pg_advisory_xact_lock(4242001)`);
    await t.query(`CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  });
  const done = new Set((await db.query<{ id: string }>(`SELECT id FROM schema_migrations`)).map((r) => r.id));
  for (const m of MIGRATIONS) {
    if (done.has(m.id)) continue;
    await db.tx(async (t) => {
      await t.query(`SELECT pg_advisory_xact_lock(4242001)`);
      const already = await t.query(`SELECT 1 FROM schema_migrations WHERE id=$1`, [m.id]);
      if (already[0]) return;
      for (const stmt of m.sql.split(/;\s*\n--\s*split\s*\n/)) {
        if (stmt.trim()) await t.query(stmt);
      }
      await t.query(`INSERT INTO schema_migrations (id) VALUES ($1)`, [m.id]);
      applied++;
    });
  }
  if (applied > 0) await db.query(LOCK_PUBLIC_API_SQL);
}

/** Conexión PostgreSQL con el mismo tratamiento de JSON que producción. */
export function connectPostgres(url: string, max = 5): Db & { end: () => Promise<void> } {
  // El código ya entrega JSON como texto (JSON.stringify). Sin esto, postgres.js lo codificaba otra vez y las columnas jsonb
  // quedaban como cadenas en vez de arreglos/objetos (PGlite no lo hacía): se detectó probando contra PostgreSQL real.
  const sql = postgres(url, {
    max,
    prepare: false,
    onnotice: () => {},
    types: { json: { to: 114, from: [114, 3802], serialize: (x: unknown) => (typeof x === "string" ? x : JSON.stringify(x)), parse: (x: string) => JSON.parse(x) } },
  });
  return Object.assign(fromPostgres(sql), { end: () => sql.end() });
}

/** Base en memoria para pruebas automáticas. */
export async function createMemoryDb(): Promise<Db> {
  // Con PG_TEST_URL, cada prueba usa una base NUEVA en un PostgreSQL real (staging/CI), nunca producción.
  const pgUrl = process.env.PG_TEST_URL;
  if (pgUrl) {
    if (process.env.DATABASE_URL && pgUrl === process.env.DATABASE_URL) throw new Error("PG_TEST_URL no puede ser la base de la app.");
    const admin = postgres(pgUrl, { max: 1, onnotice: () => {} });
    const name = `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    await admin.unsafe(`CREATE DATABASE ${name}`);
    await admin.end();
    const db = connectPostgres(pgUrl.replace(/\/[^/?]+(\?|$)/, `/${name}$1`), 3);
    await migrate(db);
    return db;
  }
  const { PGlite: PGliteCtor } = await import("@electric-sql/pglite");
  const pg = new PGliteCtor();
  const db = fromPglite(pg);
  await migrate(db);
  return db;
}

const g = globalThis as unknown as { __musicaDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!g.__musicaDb) {
    g.__musicaDb = (async () => {
      let db: Db;
      if (process.env.DATABASE_URL) {
        db = connectPostgres(process.env.DATABASE_URL);
      } else {
        if (process.env.NODE_ENV === "production") throw new Error("DATABASE_URL es obligatoria en producción; PGlite es solo para desarrollo y tests.");
        const dir = process.env.PGLITE_DIR ?? "./.data/pglite";
        fs.mkdirSync(dir, { recursive: true });
        // Import dinámico: PGlite (~27 MB) no entra en las funciones de producción (ver next.config.ts).
        const { PGlite: PGliteCtor } = await import("@electric-sql/pglite");
        db = fromPglite(new PGliteCtor(dir));
      }
      await migrate(db);
      return db;
    })().catch((err) => {
      g.__musicaDb = undefined;
      throw err;
    });
  }
  return g.__musicaDb;
}
