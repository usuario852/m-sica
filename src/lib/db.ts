import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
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

export async function migrate(db: Db) {
  await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Set((await db.query<{ id: string }>(`SELECT id FROM schema_migrations`)).map((r) => r.id));
  for (const m of MIGRATIONS) {
    if (done.has(m.id)) continue;
    await db.tx(async (t) => {
      for (const stmt of m.sql.split(/;\s*\n--\s*split\s*\n/)) {
        if (stmt.trim()) await t.query(stmt);
      }
      await t.query(`INSERT INTO schema_migrations (id) VALUES ($1)`, [m.id]);
    });
  }
}

/** Base en memoria para pruebas automáticas. */
export async function createMemoryDb(): Promise<Db> {
  const pg = new PGlite();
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
        // El código ya entrega JSON como texto (JSON.stringify). Sin esto, postgres.js lo codificaba otra vez y las columnas jsonb
        // quedaban como cadenas en vez de arreglos/objetos (PGlite no lo hacía): se detectó probando contra PostgreSQL real.
        db = fromPostgres(postgres(process.env.DATABASE_URL, {
          max: 5,
          prepare: false,
          types: { json: { to: 114, from: [114, 3802], serialize: (x: unknown) => (typeof x === "string" ? x : JSON.stringify(x)), parse: (x: string) => JSON.parse(x) } },
        }));
      } else {
        if (process.env.NODE_ENV === "production") throw new Error("DATABASE_URL es obligatoria en producción; PGlite es solo para desarrollo y tests.");
        const dir = process.env.PGLITE_DIR ?? "./.data/pglite";
        fs.mkdirSync(dir, { recursive: true });
        db = fromPglite(new PGlite(dir));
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
